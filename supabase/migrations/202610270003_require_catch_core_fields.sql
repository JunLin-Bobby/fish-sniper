-- New catches require an explicit species choice (including Not sure), method and caught_at.
-- Preserve legacy nulls: do not invent a method or relabel old catches as explicitly uncertain.
begin;

alter table public.fish_species add column is_unknown boolean not null default false;
create unique index fish_species_one_unknown_idx on public.fish_species (is_unknown)
    where is_unknown;
insert into public.fish_species
    (id, name_zh_tw, name_en, alias_zh_tw, is_active, is_unknown, sort_order)
values
    ('f1000000-0000-4000-8000-000000000027', '不確定', 'Not sure', null, true, true, 0);

-- Apply only to inserts or an explicitly updated core column. Old nullable rows remain
-- readable and cleanup/status/photo operations keep working; explicit null writes are rejected.
create function public.require_catch_core_field() returns trigger
language plpgsql set search_path = '' as $$
begin
    if (tg_argv[0] = 'species_id' and new.species_id is null)
       or (tg_argv[0] = 'fishing_method' and new.fishing_method is null) then
        raise check_violation using message = 'catch_logs_required_fields_missing';
    end if;
    return new;
end;
$$;
revoke all on function public.require_catch_core_field()
    from public, anon, authenticated, service_role;
create trigger require_catch_species before insert or update of species_id on public.catch_logs
    for each row execute function public.require_catch_core_field('species_id');
create trigger require_catch_method before insert or update of fishing_method on public.catch_logs
    for each row execute function public.require_catch_core_field('fishing_method');

-- begin_catch_submission inserts the same table, so these guards also protect multipart RPCs.
comment on column public.fish_species.is_unknown is
    'Explicit Not sure selection, distinct from a legacy null. Not a biological species.';
notify pgrst, 'reload schema';
commit;
