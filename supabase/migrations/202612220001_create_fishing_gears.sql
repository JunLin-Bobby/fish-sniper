-- 建立私人裝備單品（釣竿、捲線器、路亞）、套裝組合（至少釣竿＋捲線器）與魚獲套裝綁定。
begin;

-- 由資料庫自動維護裝備單品與套裝的 updated_at。
create function public.set_gear_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

revoke all on function public.set_gear_updated_at()
    from public, anon, authenticated, service_role;

-- 私人裝備單品：釣竿（rod）、捲線器（reel）、路亞（lure）。
create table public.gear_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    category text not null check (category in ('rod', 'reel', 'lure')),
    name text not null check (char_length(btrim(name)) between 1 and 80),
    brand text check (brand is null or char_length(btrim(brand)) <= 60),
    spec text check (spec is null or char_length(btrim(spec)) <= 120),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index gear_items_user_category_idx
    on public.gear_items (user_id, category, updated_at desc, id desc);

create trigger gear_items_set_updated_at
before update on public.gear_items
for each row execute function public.set_gear_updated_at();

-- 禁止修改既有單品的 category，避免套裝參照的釣竿／捲線器／路亞類別錯亂。
create function public.prevent_gear_item_category_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.category is distinct from old.category then
        raise check_violation using message = 'gear_items_category_immutable';
    end if;
    return new;
end;
$$;

revoke all on function public.prevent_gear_item_category_change()
    from public, anon, authenticated, service_role;

create trigger gear_items_prevent_category_change
before update of category on public.gear_items
for each row execute function public.prevent_gear_item_category_change();

alter table public.gear_items enable row level security;
revoke all on table public.gear_items from public, anon, authenticated;
grant select, insert, update, delete on table public.gear_items to service_role;

comment on table public.gear_items is
    'Private fishing gear items (rod, reel, lure). Backend-only Data API access.';

-- 私人裝備套裝：必備釣竿與捲線器、路亞選配。
-- rod_id／reel_id 使用 ON DELETE NO ACTION（敘述結束檢查），單獨刪除被引用單品會阻擋，
-- 同時不影響刪除 users 帳號時的 CASCADE 清理。
create table public.gear_setups (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    name text not null check (char_length(btrim(name)) between 1 and 60),
    rod_id uuid not null
        constraint gear_setups_rod_id_fkey references public.gear_items(id) on delete no action,
    reel_id uuid not null
        constraint gear_setups_reel_id_fkey references public.gear_items(id) on delete no action,
    lure_id uuid null
        constraint gear_setups_lure_id_fkey references public.gear_items(id) on delete set null,
    is_primary boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index gear_setups_user_order_idx
    on public.gear_setups (user_id, is_primary desc, updated_at desc, id desc);

-- 同一帳號最多只能有一組主力套裝。
create unique index gear_setups_one_primary_per_user_idx
    on public.gear_setups (user_id)
    where is_primary = true;

create trigger gear_setups_set_updated_at
before update on public.gear_setups
for each row execute function public.set_gear_updated_at();

-- 驗證套裝參照的釣竿、捲線器與選配路亞皆屬於同一 user_id 且類別相符。
create function public.validate_gear_setup_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.gear_items
        where id = new.rod_id and user_id = new.user_id and category = 'rod'
    ) then
        raise check_violation using message = 'gear_setups_invalid_item_reference';
    end if;

    if not exists (
        select 1 from public.gear_items
        where id = new.reel_id and user_id = new.user_id and category = 'reel'
    ) then
        raise check_violation using message = 'gear_setups_invalid_item_reference';
    end if;

    if new.lure_id is not null and not exists (
        select 1 from public.gear_items
        where id = new.lure_id and user_id = new.user_id and category = 'lure'
    ) then
        raise check_violation using message = 'gear_setups_invalid_item_reference';
    end if;

    return new;
end;
$$;

revoke all on function public.validate_gear_setup_refs()
    from public, anon, authenticated, service_role;

create trigger gear_setups_validate_refs
before insert or update of user_id, rod_id, reel_id, lure_id on public.gear_setups
for each row execute function public.validate_gear_setup_refs();

alter table public.gear_setups enable row level security;
revoke all on table public.gear_setups from public, anon, authenticated;
grant select, insert, update, delete on table public.gear_setups to service_role;

comment on table public.gear_setups is
    'Private fishing gear setups (rod + reel + optional lure). Backend-only Data API access.';

-- 魚獲紀錄新增選填套裝綁定；刪除套裝時保留歷史魚獲並將 gear_setup_id 設為 NULL。
alter table public.catch_logs
    add column gear_setup_id uuid null
    constraint catch_logs_gear_setup_id_fkey references public.gear_setups(id) on delete set null;

create index catch_logs_user_gear_setup_idx
    on public.catch_logs (user_id, gear_setup_id)
    where status = 'ready' and gear_setup_id is not null;

-- 防止魚獲綁定到不屬於同一使用者的套裝。
create function public.validate_catch_log_gear_setup()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.gear_setup_id is not null and not exists (
        select 1 from public.gear_setups
        where id = new.gear_setup_id and user_id = new.user_id
    ) then
        raise check_violation using message = 'catch_logs_gear_setup_not_owned';
    end if;
    return new;
end;
$$;

revoke all on function public.validate_catch_log_gear_setup()
    from public, anon, authenticated, service_role;

create trigger catch_logs_validate_gear_setup
before insert or update of user_id, gear_setup_id on public.catch_logs
for each row execute function public.validate_catch_log_gear_setup();

-- 更新帶照片提交 RPC，從 payload 讀取選填 gear_setup_id 並與座標一併寫入草稿。
create or replace function public.begin_catch_submission(
    p_user_id uuid, p_submission_id uuid, p_fingerprint text,
    p_log_id uuid, p_values jsonb, p_photos jsonb, p_attempt_id uuid default null
) returns jsonb language plpgsql set search_path = '' as $$
declare receipt public.catch_log_submissions; photo jsonb;
begin
    perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_submission_id::text, 0));
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and submission_id = p_submission_id for update;
    if found then
        if receipt.status <> 'pending' or receipt.fingerprint is not null then
            if receipt.fingerprint is not null and receipt.fingerprint <> p_fingerprint then
                return jsonb_build_object('outcome', 'conflict');
            end if;
            return jsonb_build_object('outcome', receipt.status, 'log_id', receipt.log_id);
        end if;
        if receipt.attempt_id is distinct from p_attempt_id or receipt.deadline <= clock_timestamp() then
            return jsonb_build_object('outcome', 'pending');
        end if;
    else
        if p_attempt_id is not null then return jsonb_build_object('outcome', 'failed'); end if;
        insert into public.catch_log_submissions
            (user_id, submission_id, status, deadline) values
            (p_user_id, p_submission_id, 'pending', clock_timestamp() + interval '30 seconds');
    end if;
    if jsonb_typeof(p_photos) <> 'array' or jsonb_array_length(p_photos) > 2 then
        raise exception 'Invalid photo count';
    end if;
    insert into public.catch_logs (
        id, user_id, species_id, caught_at, length_cm, weight_g, fishing_method, notes,
        latitude, longitude, gear_setup_id, status
    ) values (
        p_log_id, p_user_id, (p_values->>'species_id')::uuid, (p_values->>'caught_at')::timestamptz,
        (p_values->>'length_cm')::numeric, (p_values->>'weight_g')::numeric,
        p_values->>'fishing_method', p_values->>'notes',
        (p_values #>> '{location,latitude}')::double precision,
        (p_values #>> '{location,longitude}')::double precision,
        nullif(btrim(p_values->>'gear_setup_id'), '')::uuid, 'pending'
    );
    for photo in select value from jsonb_array_elements(p_photos) loop
        if photo->>'object_path' <>
            p_user_id::text || '/' || p_log_id::text || '/' || (photo->>'id') || '.jpg' then
            raise exception 'Invalid photo path';
        end if;
        insert into public.catch_log_photos (
            id, catch_log_id, photo_order, bucket, object_path, size_bytes, width, height, metadata
        ) values (
            (photo->>'id')::uuid, p_log_id, (photo->>'photo_order')::smallint,
            photo->>'bucket', photo->>'object_path', (photo->>'size_bytes')::integer,
            (photo->>'width')::integer, (photo->>'height')::integer, photo->'metadata'
        );
    end loop;
    update public.catch_log_submissions set fingerprint = p_fingerprint, log_id = p_log_id
        where user_id = p_user_id and submission_id = p_submission_id;
    return jsonb_build_object('outcome', 'new', 'log_id', p_log_id);
end;
$$;

revoke all on function public.begin_catch_submission(uuid,uuid,text,uuid,jsonb,jsonb,uuid)
    from public, anon, authenticated;
grant execute on function public.begin_catch_submission(uuid,uuid,text,uuid,jsonb,jsonb,uuid)
    to service_role;

notify pgrst, 'reload schema';
commit;
