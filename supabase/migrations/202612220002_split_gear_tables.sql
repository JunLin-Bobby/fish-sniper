-- 方案 B 拆表（Dev 清洗重建）：將 gear_items 拆為 gear_rods、gear_reels、gear_lures 三張強型別表，
-- 完整保留 catch_logs 歷史魚獲（僅重置測試用 gear_setup_id 並重掛外鍵）。
begin;

-- 1. 安全卸除 catch_logs 對舊 gear_setups 的外鍵與 Trigger，保留所有歷史魚獲與照片。
alter table public.catch_logs
    drop constraint if exists catch_logs_gear_setup_id_fkey;

drop trigger if exists catch_logs_validate_gear_setup on public.catch_logs;
drop function if exists public.validate_catch_log_gear_setup();

update public.catch_logs
set gear_setup_id = null
where gear_setup_id is not null;

-- 2. 清除 Dev 舊版單表結構與舊 Trigger（保留 public.set_gear_updated_at 共用函式）。
drop table if exists public.gear_setups;
drop table if exists public.gear_items;
drop function if exists public.validate_gear_setup_refs();
drop function if exists public.prevent_gear_item_category_change();

-- 3. 釣竿表（gear_rods）：柄型必填，可拋投克重／呎寸長度／Power 選填，length_cm 由 DB 自動整數換算。
create table public.gear_rods (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    name text not null check (char_length(btrim(name)) between 1 and 80),
    brand text check (brand is null or char_length(btrim(brand)) <= 60),
    rod_type text not null check (rod_type in ('spinning', 'casting')),
    lure_weight_min_g numeric(5,1)
        check (lure_weight_min_g is null or (lure_weight_min_g >= 0.1 and lure_weight_min_g <= 999)),
    lure_weight_max_g numeric(5,1)
        check (lure_weight_max_g is null or (lure_weight_max_g >= 0.1 and lure_weight_max_g <= 999)),
    length_feet smallint
        check (length_feet is null or length_feet between 1 and 30),
    length_inches smallint
        check (length_inches is null or length_inches between 0 and 11),
    length_cm integer generated always as (
        case
            when length_feet is not null then
                round((length_feet * 12 + coalesce(length_inches, 0)) * 2.54)::integer
            else null
        end
    ) stored,
    power text check (
        power is null or power in (
            'XUL', 'UL', 'UL+', 'L', 'L+', 'ML', 'ML+',
            'M', 'M+', 'MH', 'MH+', 'H', 'XH', 'XXH'
        )
    ),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint gear_rods_lure_weight_range_check check (
        lure_weight_min_g is null
        or lure_weight_max_g is null
        or lure_weight_min_g <= lure_weight_max_g
    ),
    constraint gear_rods_length_pair_check check (
        length_feet is not null or length_inches is null
    )
);

create index gear_rods_user_order_idx
    on public.gear_rods (user_id, updated_at desc, id desc);

create trigger gear_rods_set_updated_at
before update on public.gear_rods
for each row execute function public.set_gear_updated_at();

alter table public.gear_rods enable row level security;
revoke all on table public.gear_rods from public, anon, authenticated;
grant select, insert, update, delete on table public.gear_rods to service_role;

comment on table public.gear_rods is
    'Private fishing rods with required rod_type and structured casting specs. Backend-only access.';

-- 4. 捲線器表（gear_reels）：保留獨立表以供後續擴充齒比、線杯型號等欄位。
create table public.gear_reels (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    name text not null check (char_length(btrim(name)) between 1 and 80),
    brand text check (brand is null or char_length(btrim(brand)) <= 60),
    spec text check (spec is null or char_length(btrim(spec)) <= 120),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index gear_reels_user_order_idx
    on public.gear_reels (user_id, updated_at desc, id desc);

create trigger gear_reels_set_updated_at
before update on public.gear_reels
for each row execute function public.set_gear_updated_at();

alter table public.gear_reels enable row level security;
revoke all on table public.gear_reels from public, anon, authenticated;
grant select, insert, update, delete on table public.gear_reels to service_role;

comment on table public.gear_reels is
    'Private fishing reels. Backend-only Data API access.';

-- 5. 路亞表（gear_lures）：以重量（g）與長度（cm / in）取代自由文字規格。
create table public.gear_lures (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    name text not null check (char_length(btrim(name)) between 1 and 80),
    brand text check (brand is null or char_length(btrim(brand)) <= 60),
    weight_g numeric(5,1)
        check (weight_g is null or (weight_g >= 0.1 and weight_g <= 999)),
    length_value numeric(6,2)
        check (length_value is null or (length_value > 0 and length_value <= 999)),
    length_unit text
        check (length_unit is null or length_unit in ('cm', 'in')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint gear_lures_length_unit_pair_check check (
        (length_value is null) = (length_unit is null)
    )
);

create index gear_lures_user_order_idx
    on public.gear_lures (user_id, updated_at desc, id desc);

create trigger gear_lures_set_updated_at
before update on public.gear_lures
for each row execute function public.set_gear_updated_at();

alter table public.gear_lures enable row level security;
revoke all on table public.gear_lures from public, anon, authenticated;
grant select, insert, update, delete on table public.gear_lures to service_role;

comment on table public.gear_lures is
    'Private fishing lures with structured weight (g) and length (cm / in). Backend-only access.';

-- 6. 套裝組合表（gear_setups）：三條外鍵分別指向三張獨立裝備表，天然防止類別錯置。
create table public.gear_setups (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    name text not null check (char_length(btrim(name)) between 1 and 60),
    rod_id uuid not null
        constraint gear_setups_rod_id_fkey references public.gear_rods(id) on delete no action,
    reel_id uuid not null
        constraint gear_setups_reel_id_fkey references public.gear_reels(id) on delete no action,
    lure_id uuid null
        constraint gear_setups_lure_id_fkey references public.gear_lures(id) on delete set null,
    is_primary boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index gear_setups_user_order_idx
    on public.gear_setups (user_id, is_primary desc, updated_at desc, id desc);

create unique index gear_setups_one_primary_per_user_idx
    on public.gear_setups (user_id)
    where is_primary = true;

create trigger gear_setups_set_updated_at
before update on public.gear_setups
for each row execute function public.set_gear_updated_at();

-- 驗證套裝所選的釣竿、捲線器與選配路亞皆屬於同一位使用者。
create function public.validate_gear_setup_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.gear_rods where id = new.rod_id and user_id = new.user_id
    ) then
        raise check_violation using message = 'gear_setups_invalid_item_reference';
    end if;

    if not exists (
        select 1 from public.gear_reels where id = new.reel_id and user_id = new.user_id
    ) then
        raise check_violation using message = 'gear_setups_invalid_item_reference';
    end if;

    if new.lure_id is not null and not exists (
        select 1 from public.gear_lures where id = new.lure_id and user_id = new.user_id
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
    'Private fishing gear setups referencing gear_rods, gear_reels, and optional gear_lures.';

-- 7. 重新掛回 catch_logs.gear_setup_id 外鍵與跨帳號擁有權保護 Trigger。
alter table public.catch_logs
    add constraint catch_logs_gear_setup_id_fkey
    foreign key (gear_setup_id) references public.gear_setups(id) on delete set null;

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

notify pgrst, 'reload schema';
commit;
