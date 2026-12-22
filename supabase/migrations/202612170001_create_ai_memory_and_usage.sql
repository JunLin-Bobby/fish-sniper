begin;

-- 單一聊天視窗的私人對話紀錄；僅保存 user 與 assistant 訊息及精簡前端軌跡。
create table public.ai_messages (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    role text not null check (role in ('user', 'assistant')),
    content text not null check (char_length(content) >= 1),
    trace_summary jsonb not null default '[]'::jsonb
        check (jsonb_typeof(trace_summary) = 'array'),
    created_at timestamptz not null default now()
);

create index ai_messages_user_created_idx
    on public.ai_messages (user_id, created_at desc, id desc);

alter table public.ai_messages enable row level security;
revoke all on table public.ai_messages from public, anon, authenticated;
grant select, insert, delete on table public.ai_messages to service_role;

comment on table public.ai_messages is
    'Private single-thread AI chat history. Backend-only Data API access.';

-- 首頁當日建議快取；以魚獲版本指紋與到期時間判斷是否有效，維持單向依賴。
create table public.ai_daily_brief_cache (
    user_id uuid not null references public.users(id) on delete cascade,
    location_key text not null check (char_length(btrim(location_key)) between 1 and 64),
    forecast_date date not null,
    locale text not null check (locale in ('zh-TW', 'en')),
    content text not null check (char_length(content) >= 1),
    trace_summary jsonb not null default '[]'::jsonb
        check (jsonb_typeof(trace_summary) = 'array'),
    catch_logs_fingerprint text not null
        check (char_length(btrim(catch_logs_fingerprint)) >= 1),
    created_at timestamptz not null default now(),
    expires_at timestamptz not null check (expires_at > created_at),
    primary key (user_id, location_key, forecast_date, locale)
);

alter table public.ai_daily_brief_cache enable row level security;
revoke all on table public.ai_daily_brief_cache from public, anon, authenticated;
grant select, insert, update, delete on table public.ai_daily_brief_cache to service_role;

comment on table public.ai_daily_brief_cache is
    'Cached AI daily fishing briefs invalidated by expiry or catch log fingerprint.';

-- 每帳號每日 AI 請求次數與 Token 用量統計；跨後端重啟保留。
create table public.ai_usage_daily (
    user_id uuid not null references public.users(id) on delete cascade,
    usage_date date not null,
    request_count integer not null default 0 check (request_count >= 0),
    input_tokens integer not null default 0 check (input_tokens >= 0),
    output_tokens integer not null default 0 check (output_tokens >= 0),
    updated_at timestamptz not null default now(),
    primary key (user_id, usage_date)
);

alter table public.ai_usage_daily enable row level security;
revoke all on table public.ai_usage_daily from public, anon, authenticated;
grant select, insert, update on table public.ai_usage_daily to service_role;

comment on table public.ai_usage_daily is
    'Per-user daily AI request count and token usage for quota enforcement.';

-- 唯讀計算該帳號已發布魚獲的版本指紋，讓 catch_logs 不必反向依賴 aiagent。
create or replace function public.get_catch_logs_fingerprint(
    p_user_id uuid
) returns text
language plpgsql
stable
set search_path = ''
as $$
declare
    v_count bigint;
    v_latest timestamptz;
begin
    select count(*), max(updated_at)
    into v_count, v_latest
    from public.catch_logs
    where user_id = p_user_id and status = 'ready';

    if v_count = 0 or v_latest is null then
        return '0:none';
    end if;

    return v_count::text || ':' ||
        to_char(v_latest at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
end;
$$;

revoke all on function public.get_catch_logs_fingerprint(uuid)
    from public, anon, authenticated;
grant execute on function public.get_catch_logs_fingerprint(uuid)
    to service_role;

-- 原子檢查並預佔 1 次每日額度；並發請求時以交易層級鎖確保不超發。
create or replace function public.reserve_ai_daily_quota(
    p_user_id uuid,
    p_usage_date date,
    p_daily_limit integer
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
    v_row public.ai_usage_daily;
begin
    if p_daily_limit < 1 then
        raise exception 'daily_limit must be positive';
    end if;

    perform pg_advisory_xact_lock(
        hashtextextended('ai_quota:' || p_user_id::text || ':' || p_usage_date::text, 0)
    );

    insert into public.ai_usage_daily (user_id, usage_date)
    values (p_user_id, p_usage_date)
    on conflict (user_id, usage_date) do nothing;

    select * into v_row
    from public.ai_usage_daily
    where user_id = p_user_id and usage_date = p_usage_date
    for update;

    if v_row.request_count >= p_daily_limit then
        return jsonb_build_object(
            'allowed', false,
            'usage', to_jsonb(v_row)
        );
    end if;

    update public.ai_usage_daily
    set request_count = request_count + 1,
        updated_at = now()
    where user_id = p_user_id and usage_date = p_usage_date
    returning * into v_row;

    return jsonb_build_object(
        'allowed', true,
        'usage', to_jsonb(v_row)
    );
end;
$$;

revoke all on function public.reserve_ai_daily_quota(uuid, date, integer)
    from public, anon, authenticated;
grant execute on function public.reserve_ai_daily_quota(uuid, date, integer)
    to service_role;

-- 代理完成後原子累加本次消耗的 Token 數，不覆蓋同時進行的其他請求統計。
create or replace function public.record_ai_token_usage(
    p_user_id uuid,
    p_usage_date date,
    p_input_tokens integer,
    p_output_tokens integer
) returns void
language plpgsql
set search_path = ''
as $$
begin
    insert into public.ai_usage_daily (
        user_id, usage_date, request_count, input_tokens, output_tokens, updated_at
    )
    values (
        p_user_id,
        p_usage_date,
        0,
        greatest(coalesce(p_input_tokens, 0), 0),
        greatest(coalesce(p_output_tokens, 0), 0),
        now()
    )
    on conflict (user_id, usage_date) do update
    set input_tokens = public.ai_usage_daily.input_tokens + greatest(coalesce(p_input_tokens, 0), 0),
        output_tokens = public.ai_usage_daily.output_tokens + greatest(coalesce(p_output_tokens, 0), 0),
        updated_at = now();
end;
$$;

revoke all on function public.record_ai_token_usage(uuid, date, integer, integer)
    from public, anon, authenticated;
grant execute on function public.record_ai_token_usage(uuid, date, integer, integer)
    to service_role;

notify pgrst, 'reload schema';
commit;
