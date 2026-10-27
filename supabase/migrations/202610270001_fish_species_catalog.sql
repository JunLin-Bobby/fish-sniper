-- Run once, after submission_recovery. Pause uploads and deploy the matching API/UI together.
-- User-approved destructive change: discard ALL old free-text species names, not catch logs/photos.
begin;

create table public.fish_species (
    id uuid primary key default gen_random_uuid(),
    name_zh_tw text not null check (char_length(btrim(name_zh_tw)) between 1 and 100),
    name_en text not null check (char_length(btrim(name_en)) between 1 and 100),
    alias_zh_tw text check (char_length(btrim(alias_zh_tw)) between 1 and 100),
    is_active boolean not null default true,
    sort_order smallint not null default 0
);

-- Stable IDs are shared across environments. Aliases assist search; they are not extra species.
-- Catalog names are product labels approved by the owner, not a full taxonomic authority.
insert into public.fish_species (id, name_zh_tw, name_en, alias_zh_tw, sort_order) values
('f1000000-0000-4000-8000-000000000001', '大口黑鱸', 'Largemouth bass', null, 1),
('f1000000-0000-4000-8000-000000000002', '小口黑鱸', 'Smallmouth bass', null, 2),
('f1000000-0000-4000-8000-000000000003', '藍鰓太陽魚', 'Bluegill', null, 3),
('f1000000-0000-4000-8000-000000000004', '黑莓鱸', 'Black crappie', null, 4),
('f1000000-0000-4000-8000-000000000005', '白莓鱸', 'White crappie', null, 5),
('f1000000-0000-4000-8000-000000000006', '虹鱒', 'Rainbow trout', null, 6),
('f1000000-0000-4000-8000-000000000007', '褐鱒', 'Brown trout', null, 7),
('f1000000-0000-4000-8000-000000000008', '斑點叉尾鮰', 'Channel catfish', null, 8),
('f1000000-0000-4000-8000-000000000009', '扁頭鯰', 'Flathead catfish', null, 9),
('f1000000-0000-4000-8000-000000000010', '黃鱸', 'Yellow perch', null, 10),
('f1000000-0000-4000-8000-000000000011', '大眼梭鱸', 'Walleye', null, 11),
('f1000000-0000-4000-8000-000000000012', '白斑狗魚', 'Northern pike', null, 12),
('f1000000-0000-4000-8000-000000000013', '鯉魚', 'Common carp', '在來鯉', 13),
('f1000000-0000-4000-8000-000000000014', '草魚', 'Grass carp', '鯇', 14),
('f1000000-0000-4000-8000-000000000015', '青魚', 'Black carp', '烏鰡', 15),
('f1000000-0000-4000-8000-000000000016', '鱅', 'Bighead carp', '大頭鰱', 16),
('f1000000-0000-4000-8000-000000000017', '尼羅口孵非鯽', 'Nile tilapia', '吳郭魚', 17),
('f1000000-0000-4000-8000-000000000018', '臺灣白甲魚', 'Taiwan shoveljaw carp', '苦花', 18),
('f1000000-0000-4000-8000-000000000019', '粗首馬口鱲', 'Taiwan chub', '粗首鱲', 19),
('f1000000-0000-4000-8000-000000000020', '臺灣鬚鱲', 'Formosan stripe dace', '臺灣馬口魚', 20),
('f1000000-0000-4000-8000-000000000021', '臺灣石𩼧', 'Taiwan striped barb', '石賓', 21),
('f1000000-0000-4000-8000-000000000022', '線鱧', 'Striped snakehead', '泰國鱧', 22),
('f1000000-0000-4000-8000-000000000023', '曲腰', 'Topmouth culter', '翹嘴鮊', 23),
('f1000000-0000-4000-8000-000000000024', '盾鱧', 'Giant snakehead', '魚虎', 24),
('f1000000-0000-4000-8000-000000000025', '鱧魚', 'Blotched snakehead', '台灣雷魚', 25),
('f1000000-0000-4000-8000-000000000026', '月鱧', 'Small snakehead', '七星鱧', 26);

alter table public.fish_species enable row level security;
revoke all on public.fish_species from public, anon, authenticated, service_role;
grant select on public.fish_species to service_role;

-- New nullable column naturally leaves ALL existing catches unspecified, without touching photos.
alter table public.catch_logs add column species_id uuid
    references public.fish_species(id) on delete restrict;
create index catch_logs_species_id_idx on public.catch_logs (species_id)
    where species_id is not null;

-- New/changed selections must be active; unchanged historical associations remain editable.
-- Row lock closes the race between API validation and a concurrent catalog deactivation.
create function public.validate_catch_species() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if new.species_id is null then return new; end if;
    if tg_op = 'UPDATE' and old.species_id is not distinct from new.species_id then
        return new;
    end if;
    perform 1 from public.fish_species where id = new.species_id and is_active for share;
    if not found then
        raise check_violation using message = 'catch_logs_species_not_selectable',
            constraint = 'catch_logs_species_selectable';
    end if;
    return new;
end;
$$;
revoke all on function public.validate_catch_species()
    from public, anon, authenticated, service_role;
create trigger validate_catch_species before insert or update of species_id on public.catch_logs
    for each row execute function public.validate_catch_species();

-- Preserve the existing receipt, attempt/deadline fencing, photo manifest and atomicity.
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
        id, user_id, species_id, caught_at, length_cm, weight_g, fishing_method, notes, status
    ) values (
        p_log_id, p_user_id, (p_values->>'species_id')::uuid, (p_values->>'caught_at')::timestamptz,
        (p_values->>'length_cm')::numeric, (p_values->>'weight_g')::numeric,
        p_values->>'fishing_method', p_values->>'notes', 'pending'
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

-- Deliberately no name-to-ID mapping: the owner approved clearing all old species text.
alter table public.catch_logs drop column species_name;
comment on table public.fish_species is
    'Owner-maintained catalog. Optional catch association; names/alias do not identify the species.';
notify pgrst, 'reload schema';
commit;
