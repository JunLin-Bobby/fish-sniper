-- Rename product display labels only; keep species UUIDs, English names and catch associations.
update public.fish_species
set name_zh_tw = case id
    when 'f1000000-0000-4000-8000-000000000001'::uuid then '大嘴黑鱸'
    when 'f1000000-0000-4000-8000-000000000002'::uuid then '小嘴黑鱸'
end
where id in (
    'f1000000-0000-4000-8000-000000000001'::uuid,
    'f1000000-0000-4000-8000-000000000002'::uuid
);
