-- Run after ALL migrations in a disposable database; fixtures and catalog changes roll back.
begin;
insert into public.users (id, google_sub, email) values
    ('12000000-0000-0000-0000-000000000001', 'species-sql-a', 'species@example.test');

do $$
begin
    if (select count(*) from public.fish_species) <> 27 then
        raise exception 'Catalog must contain 26 species and one explicit Not sure choice';
    end if;
    if (select count(*) from public.fish_species where is_unknown) <> 1 then
        raise exception 'Exactly one explicit Not sure choice is required';
    end if;
    if (select name_zh_tw from public.fish_species
        where id = 'f1000000-0000-4000-8000-000000000001') <> '大嘴黑鱸'
        or (select name_zh_tw from public.fish_species
        where id = 'f1000000-0000-4000-8000-000000000002') <> '小嘴黑鱸' then
        raise exception 'Bass display names were not updated';
    end if;
    if exists (select from information_schema.columns
        where table_schema = 'public' and table_name = 'catch_logs'
        and column_name = 'species_name') then
        raise exception 'Old free-text field was not removed';
    end if;
    if has_table_privilege('anon', 'public.fish_species', 'select')
        or has_table_privilege('authenticated', 'public.fish_species', 'select')
        or not has_table_privilege('service_role', 'public.fish_species', 'select')
        or has_table_privilege('service_role', 'public.fish_species', 'update') then
        raise exception 'Catalog grants are incorrect';
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.fish_species'::regclass) then
        raise exception 'Catalog RLS is not enabled';
    end if;
    if (select alias_zh_tw from public.fish_species
        where id = 'f1000000-0000-4000-8000-000000000001') is not null then
        raise exception 'Unapproved English alias retained';
    end if;
end $$;

set local role service_role;
-- Official catalog is read-only, but the backend can select active species in catches.
insert into public.catch_logs (id, user_id, species_id, caught_at, fishing_method) values
    ('22000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000001',
     'f1000000-0000-4000-8000-000000000001', now(), 'lure');
insert into public.catch_logs (id, user_id, species_id, caught_at, fishing_method) values
    ('22000000-0000-0000-0000-000000000002', '12000000-0000-0000-0000-000000000001',
     'f1000000-0000-4000-8000-000000000027', now(), 'lure');
reset role;

update public.fish_species set is_active = false, name_en = 'Updated catalog name'
    where id = 'f1000000-0000-4000-8000-000000000001';

set local role service_role;
-- Historical species can remain unchanged when editing, including a full-form PATCH.
update public.catch_logs set notes = 'still editable',
    species_id = 'f1000000-0000-4000-8000-000000000001'
    where id = '22000000-0000-0000-0000-000000000001';

do $$
declare outcome jsonb;
begin
    if not exists (select from public.catch_logs c join public.fish_species s on c.species_id = s.id
        where c.id = '22000000-0000-0000-0000-000000000001'
        and s.name_en = 'Updated catalog name' and not s.is_active) then
        raise exception 'Historical species cannot be read';
    end if;
    begin
        update public.catch_logs set species_id = 'f1000000-0000-4000-8000-000000000001'
            where id = '22000000-0000-0000-0000-000000000002';
        raise exception 'Inactive selection accepted';
    exception when check_violation then null;
    end;
    begin
        perform public.begin_catch_submission(
            '12000000-0000-0000-0000-000000000001', gen_random_uuid(), repeat('a',64),
            gen_random_uuid(),
            '{"species_id":"f1000000-0000-4000-8000-000000000001","fishing_method":"lure","caught_at":"2026-10-27T00:00:00Z"}',
            '[]');
        raise exception 'Multipart RPC accepted inactive species';
    exception when check_violation then null;
    end;
    begin
        update public.catch_logs set species_id = gen_random_uuid()
            where id = '22000000-0000-0000-0000-000000000002';
        raise exception 'Unknown species accepted';
    exception when check_violation then null;
    end;
    outcome := public.begin_catch_submission(
        '12000000-0000-0000-0000-000000000001', gen_random_uuid(), repeat('b',64),
        gen_random_uuid(), '{"species_id":"f1000000-0000-4000-8000-000000000027","fishing_method":"lure","caught_at":"2026-10-27T00:00:00Z"}', '[]');
    if outcome->>'outcome' <> 'new' then raise exception 'Explicit Not sure RPC failed'; end if;
end $$;

update public.catch_logs set species_id = 'f1000000-0000-4000-8000-000000000027'
    where id = '22000000-0000-0000-0000-000000000001';
reset role;

-- Referenced catalog rows cannot be deleted, even by a privileged migration author.
update public.catch_logs set species_id = 'f1000000-0000-4000-8000-000000000002'
    where id = '22000000-0000-0000-0000-000000000001';
do $$
begin
    begin
        delete from public.fish_species where id = 'f1000000-0000-4000-8000-000000000002';
        raise exception 'Referenced species deletion accepted';
    exception when foreign_key_violation or restrict_violation then null;
    end;
end $$;
rollback;
