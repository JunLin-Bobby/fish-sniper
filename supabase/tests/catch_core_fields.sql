-- Validate guards on actual PostgreSQL writes, including direct service-role and multipart RPC.
begin;
insert into public.users (id, google_sub, email) values
    ('14000000-0000-0000-0000-000000000001', 'core-fields-test', 'core@example.test');
set local role service_role;
do $$
declare
    owner_id uuid := '14000000-0000-0000-0000-000000000001';
    selected uuid := 'f1000000-0000-4000-8000-000000000027';
    lid uuid := gen_random_uuid();
    result jsonb;
begin
    begin
        insert into public.catch_logs(user_id,caught_at) values (owner_id,now());
        raise exception 'Empty catch accepted';
    exception when check_violation then null;
    end;
    begin
        insert into public.catch_logs(user_id,caught_at,species_id) values (owner_id,now(),selected);
        raise exception 'Missing method accepted';
    exception when check_violation then null;
    end;
    begin
        insert into public.catch_logs(user_id,caught_at,fishing_method) values (owner_id,now(),'lure');
        raise exception 'Missing species accepted';
    exception when check_violation then null;
    end;
    begin
        perform public.begin_catch_submission(owner_id,gen_random_uuid(),repeat('a',64),
            gen_random_uuid(),'{"caught_at":"2026-10-27T00:00:00Z"}','[]');
        raise exception 'RPC accepted missing core fields';
    exception when check_violation then null;
    end;
    insert into public.catch_logs(id,user_id,caught_at,species_id,fishing_method)
        values (lid,owner_id,now(),selected,'other');
    begin
        update public.catch_logs set species_id = null where id = lid;
        raise exception 'Cleared required species';
    exception when check_violation then null;
    end;
    begin
        update public.catch_logs set fishing_method = null where id = lid;
        raise exception 'Cleared required method';
    exception when check_violation then null;
    end;
    begin
        update public.catch_logs set fishing_method = 'unknown' where id = lid;
        raise exception 'Unapproved unknown method accepted';
    exception when check_violation then null;
    end;
    result := public.begin_catch_submission(owner_id,gen_random_uuid(),repeat('b',64),
        gen_random_uuid(),jsonb_build_object('caught_at',now(),'species_id',selected,
        'fishing_method','fly_fishing'),'[]');
    if result->>'outcome' <> 'new' then raise exception 'Valid core fields failed'; end if;
    if not exists (select from public.fish_species where id=selected and is_unknown and is_active) then
        raise exception 'Uncertain choice is not explicitly identifiable';
    end if;
end $$;
reset role;
rollback;
