begin;

-- 座標是魚獲的選填欄位。既有紀錄保留空值。
alter table public.catch_logs
    add column latitude double precision,
    add column longitude double precision,
    add constraint catch_logs_location_check check (
        (latitude is null and longitude is null)
        or (
            latitude is not null and longitude is not null
            and latitude between -90 and 90
            and longitude between -180 and 180
        )
    );

-- 依擁有者與視野查詢時，只索引已發布且有座標的魚獲。
create index catch_logs_map_markers_idx on public.catch_logs (user_id, latitude, longitude)
    where status = 'ready' and latitude is not null and longitude is not null;

-- 照片草稿從既有 JSON payload 讀取座標，並沿用提交收據與發布流程。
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
        latitude, longitude, status
    ) values (
        p_log_id, p_user_id, (p_values->>'species_id')::uuid, (p_values->>'caught_at')::timestamptz,
        (p_values->>'length_cm')::numeric, (p_values->>'weight_g')::numeric,
        p_values->>'fishing_method', p_values->>'notes',
        (p_values #>> '{location,latitude}')::double precision,
        (p_values #>> '{location,longitude}')::double precision, 'pending'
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
