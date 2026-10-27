


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."begin_catch_photo_delete"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare photo public.catch_log_photos;
begin
    perform 1 from public.catch_logs
        where id = p_log_id and user_id = p_user_id and status = 'ready' for update;
    if not found then return null; end if;
    update public.catch_log_photos set status = 'deleting'
        where id = p_photo_id and catch_log_id = p_log_id and status in ('ready', 'deleting')
        returning * into photo;
    if not found then return null; end if;
    return to_jsonb(photo);
end;
$$;


ALTER FUNCTION "public"."begin_catch_photo_delete"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."begin_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_fingerprint" "text", "p_log_id" "uuid", "p_values" "jsonb", "p_photos" "jsonb", "p_attempt_id" "uuid" DEFAULT NULL::"uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."begin_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_fingerprint" "text", "p_log_id" "uuid", "p_values" "jsonb", "p_photos" "jsonb", "p_attempt_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."claim_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid", "p_delete" boolean DEFAULT false, "p_stale" boolean DEFAULT false) RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare record public.catch_logs; receipt public.catch_log_submissions;
begin
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and log_id = p_log_id;
    if found then
        perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || receipt.submission_id::text, 0));
    end if;
    select * into record from public.catch_logs
        where id = p_log_id and user_id = p_user_id for update;
    if not found then return false; end if;
    if record.status in ('cleanup_pending', 'deleting') then return true; end if;
    if p_delete and record.status = 'ready' then
        update public.catch_logs set status = 'deleting', cleanup_after = now() where id = p_log_id;
        update public.catch_log_submissions set status = 'deleted'
            where user_id = p_user_id and log_id = p_log_id;
        return true;
    end if;
    if not p_delete and record.status = 'pending' then
        if p_stale and receipt.deadline > clock_timestamp() then return false; end if;
        if p_stale and receipt.submission_id is null
            and record.updated_at > now() - interval '1 hour' then return false; end if;
        update public.catch_logs set status = 'cleanup_pending',
            cleanup_after = now() + interval '5 minutes' where id = p_log_id;
        update public.catch_log_submissions set status = 'failed'
            where user_id = p_user_id and log_id = p_log_id;
        return true;
    end if;
    return false;
end;
$$;


ALTER FUNCTION "public"."claim_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid", "p_delete" boolean, "p_stale" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."expire_catch_submissions"() RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare entry record; total integer := 0;
begin
    for entry in select user_id, submission_id from public.catch_log_submissions
        where status = 'pending' and deadline <= clock_timestamp()
        order by user_id, submission_id limit 100 loop
        perform public.resolve_catch_submission(entry.user_id, entry.submission_id);
        total := total + 1;
    end loop;
    return total;
end;
$$;


ALTER FUNCTION "public"."expire_catch_submissions"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fail_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare receipt public.catch_log_submissions;
begin
    perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_submission_id::text, 0));
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and submission_id = p_submission_id for update;
    if found and receipt.status = 'pending' and receipt.attempt_id = p_attempt_id then
        if receipt.log_id is not null then
            perform public.claim_catch_cleanup(p_user_id, receipt.log_id);
        end if;
        update public.catch_log_submissions set status = 'failed'
            where user_id = p_user_id and submission_id = p_submission_id;
    end if;
    return public.resolve_catch_submission(p_user_id, p_submission_id);
end;
$$;


ALTER FUNCTION "public"."fail_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."finish_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare record public.catch_logs; receipt public.catch_log_submissions;
begin
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and log_id = p_log_id;
    if found then
        perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || receipt.submission_id::text, 0));
    end if;
    select * into record from public.catch_logs
        where id = p_log_id and user_id = p_user_id for update;
    if not found or record.status not in ('cleanup_pending', 'deleting')
        or record.cleanup_after > now() then return false; end if;
    update public.catch_log_submissions
        set status = case when record.status = 'deleting' then 'deleted' else 'failed' end
        where user_id = p_user_id and log_id = p_log_id;
    delete from public.catch_logs where id = p_log_id;
    return true;
end;
$$;


ALTER FUNCTION "public"."finish_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."mark_catch_photo_uploaded"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    perform 1 from public.catch_logs
        where id = p_log_id and user_id = p_user_id and status = 'pending' for update;
    if not found then return false; end if;
    update public.catch_log_photos set status = 'uploaded'
        where id = p_photo_id and catch_log_id = p_log_id and status = 'pending';
    return found;
end;
$$;


ALTER FUNCTION "public"."mark_catch_photo_uploaded"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."publish_catch_submission"("p_user_id" "uuid", "p_log_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare record public.catch_logs; receipt public.catch_log_submissions;
begin
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and log_id = p_log_id;
    if not found then return null; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || receipt.submission_id::text, 0));
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and submission_id = receipt.submission_id for update;
    select * into record from public.catch_logs
        where id = p_log_id and user_id = p_user_id for update;
    if not found then return null; end if;
    if record.status = 'ready' then return to_jsonb(record); end if;
    if receipt.status <> 'pending' or receipt.deadline <= clock_timestamp() then
        perform public.resolve_catch_submission(p_user_id, receipt.submission_id);
        return null;
    end if;
    if record.status <> 'pending' or exists (
        select 1 from public.catch_log_photos where catch_log_id = p_log_id and status <> 'uploaded'
    ) then return null; end if;
    update public.catch_log_photos set status = 'ready' where catch_log_id = p_log_id;
    update public.catch_logs set status = 'ready' where id = p_log_id returning * into record;
    update public.catch_log_submissions set status = 'ready'
        where user_id = p_user_id and log_id = p_log_id;
    return to_jsonb(record);
end;
$$;


ALTER FUNCTION "public"."publish_catch_submission"("p_user_id" "uuid", "p_log_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."register_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare receipt public.catch_log_submissions;
begin
    perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_submission_id::text, 0));
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and submission_id = p_submission_id for update;
    if found then
        return jsonb_build_object('outcome', receipt.status, 'log_id', receipt.log_id);
    end if;
    insert into public.catch_log_submissions
        (user_id, submission_id, status, attempt_id, deadline)
        values (p_user_id, p_submission_id, 'pending', p_attempt_id,
            clock_timestamp() + make_interval(secs => least(greatest(p_seconds, 1), 120)));
    return jsonb_build_object('outcome', 'new');
end;
$$;


ALTER FUNCTION "public"."register_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."resolve_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare receipt public.catch_log_submissions;
begin
    perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_submission_id::text, 0));
    select * into receipt from public.catch_log_submissions
        where user_id = p_user_id and submission_id = p_submission_id for update;
    if not found then
        insert into public.catch_log_submissions (user_id, submission_id, status, deadline)
            values (p_user_id, p_submission_id, 'failed', clock_timestamp());
        return jsonb_build_object('status', 'failed', 'log_id', null, 'retry_after_ms', 0);
    end if;
    if receipt.status = 'pending' and receipt.deadline <= clock_timestamp() then
        if receipt.log_id is not null then
            perform public.claim_catch_cleanup(p_user_id, receipt.log_id);
        end if;
        update public.catch_log_submissions set status = 'failed'
            where user_id = p_user_id and submission_id = p_submission_id;
        receipt.status := 'failed';
    end if;
    return jsonb_build_object('status', receipt.status, 'log_id', receipt.log_id,
        'retry_after_ms', case when receipt.status = 'pending' then
            greatest(250, ceil(extract(epoch from (receipt.deadline - clock_timestamp())) * 1000)::integer + 100)
            else 0 end);
end;
$$;


ALTER FUNCTION "public"."resolve_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_catch_log_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    new.updated_at = now();
    return new;
end;
$$;


ALTER FUNCTION "public"."set_catch_log_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."start_catch_processing"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_submission_id::text, 0));
    update public.catch_log_submissions
        set deadline = clock_timestamp() + make_interval(secs => least(greatest(p_seconds, 1), 120))
        where user_id = p_user_id and submission_id = p_submission_id
        and attempt_id = p_attempt_id and status = 'pending' and fingerprint is null
        and deadline > clock_timestamp();
    return found;
end;
$$;


ALTER FUNCTION "public"."start_catch_processing"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_catch_species"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."validate_catch_species"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."catch_log_photos" (
    "id" "uuid" NOT NULL,
    "catch_log_id" "uuid" NOT NULL,
    "photo_order" smallint NOT NULL,
    "bucket" "text" NOT NULL,
    "object_path" "text" NOT NULL,
    "content_type" "text" DEFAULT 'image/jpeg'::"text" NOT NULL,
    "size_bytes" integer NOT NULL,
    "width" integer NOT NULL,
    "height" integer NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "catch_log_photos_bucket_check" CHECK (("bucket" = 'catch-photos'::"text")),
    CONSTRAINT "catch_log_photos_content_type_check" CHECK (("content_type" = 'image/jpeg'::"text")),
    CONSTRAINT "catch_log_photos_height_check" CHECK (("height" > 0)),
    CONSTRAINT "catch_log_photos_metadata_check" CHECK (("jsonb_typeof"("metadata") = 'object'::"text")),
    CONSTRAINT "catch_log_photos_photo_order_check" CHECK ((("photo_order" >= 1) AND ("photo_order" <= 2))),
    CONSTRAINT "catch_log_photos_size_bytes_check" CHECK (("size_bytes" > 0)),
    CONSTRAINT "catch_log_photos_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'uploaded'::"text", 'ready'::"text", 'deleting'::"text"]))),
    CONSTRAINT "catch_log_photos_width_check" CHECK (("width" > 0))
);


ALTER TABLE "public"."catch_log_photos" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."catch_log_submissions" (
    "user_id" "uuid" NOT NULL,
    "submission_id" "uuid" NOT NULL,
    "fingerprint" "text",
    "log_id" "uuid",
    "status" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempt_id" "uuid",
    "deadline" timestamp with time zone DEFAULT ("now"() + '00:00:45'::interval) NOT NULL,
    CONSTRAINT "catch_log_submissions_fingerprint_check" CHECK (("fingerprint" ~ '^[a-f0-9]{64}$'::"text")),
    CONSTRAINT "catch_log_submissions_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'ready'::"text", 'failed'::"text", 'deleted'::"text"])))
);


ALTER TABLE "public"."catch_log_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."catch_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "caught_at" timestamp with time zone NOT NULL,
    "length_cm" numeric,
    "weight_g" numeric,
    "fishing_method" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "status" "text" DEFAULT 'ready'::"text" NOT NULL,
    "cleanup_after" timestamp with time zone,
    "species_id" "uuid",
    CONSTRAINT "catch_logs_caught_at_check" CHECK ("isfinite"("caught_at")),
    CONSTRAINT "catch_logs_fishing_method_check" CHECK (("fishing_method" = ANY (ARRAY['lure'::"text", 'front_strike'::"text", 'bottom'::"text", 'hand_pole'::"text", 'fly_fishing'::"text", 'other'::"text"]))),
    CONSTRAINT "catch_logs_length_cm_check" CHECK ((("length_cm" > (0)::numeric) AND ("length_cm" < 'Infinity'::numeric))),
    CONSTRAINT "catch_logs_notes_check" CHECK (("char_length"("notes") <= 2000)),
    CONSTRAINT "catch_logs_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'ready'::"text", 'cleanup_pending'::"text", 'deleting'::"text"]))),
    CONSTRAINT "catch_logs_weight_g_check" CHECK ((("weight_g" > (0)::numeric) AND ("weight_g" < 'Infinity'::numeric)))
);


ALTER TABLE "public"."catch_logs" OWNER TO "postgres";


COMMENT ON TABLE "public"."catch_logs" IS 'Private single-fish catch logs. Backend-only Data API access; no public sharing.';



CREATE TABLE IF NOT EXISTS "public"."fish_species" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name_zh_tw" "text" NOT NULL,
    "name_en" "text" NOT NULL,
    "alias_zh_tw" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "sort_order" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT "fish_species_alias_zh_tw_check" CHECK ((("char_length"("btrim"("alias_zh_tw")) >= 1) AND ("char_length"("btrim"("alias_zh_tw")) <= 100))),
    CONSTRAINT "fish_species_name_en_check" CHECK ((("char_length"("btrim"("name_en")) >= 1) AND ("char_length"("btrim"("name_en")) <= 100))),
    CONSTRAINT "fish_species_name_zh_tw_check" CHECK ((("char_length"("btrim"("name_zh_tw")) >= 1) AND ("char_length"("btrim"("name_zh_tw")) <= 100)))
);


ALTER TABLE "public"."fish_species" OWNER TO "postgres";


COMMENT ON TABLE "public"."fish_species" IS 'Owner-maintained catalog. Optional catch association; names/alias do not identify the species.';



CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "google_sub" "text",
    "email" "text" NOT NULL,
    "display_name" "text",
    "avatar_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_login_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."users" OWNER TO "postgres";


ALTER TABLE ONLY "public"."catch_log_photos"
    ADD CONSTRAINT "catch_log_photos_catch_log_id_photo_order_key" UNIQUE ("catch_log_id", "photo_order");



ALTER TABLE ONLY "public"."catch_log_photos"
    ADD CONSTRAINT "catch_log_photos_object_path_key" UNIQUE ("object_path");



ALTER TABLE ONLY "public"."catch_log_photos"
    ADD CONSTRAINT "catch_log_photos_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."catch_log_submissions"
    ADD CONSTRAINT "catch_log_submissions_pkey" PRIMARY KEY ("user_id", "submission_id");



ALTER TABLE ONLY "public"."catch_logs"
    ADD CONSTRAINT "catch_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."fish_species"
    ADD CONSTRAINT "fish_species_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");



CREATE INDEX "catch_logs_cleanup_idx" ON "public"."catch_logs" USING "btree" ("status", "updated_at") WHERE ("status" <> 'ready'::"text");



CREATE INDEX "catch_logs_species_id_idx" ON "public"."catch_logs" USING "btree" ("species_id") WHERE ("species_id" IS NOT NULL);



CREATE INDEX "catch_logs_user_caught_at_idx" ON "public"."catch_logs" USING "btree" ("user_id", "caught_at" DESC, "id" DESC);



CREATE INDEX "catch_submissions_expiry_idx" ON "public"."catch_log_submissions" USING "btree" ("deadline") WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "users_google_sub_unique" ON "public"."users" USING "btree" ("google_sub");



CREATE OR REPLACE TRIGGER "catch_logs_set_updated_at" BEFORE UPDATE ON "public"."catch_logs" FOR EACH ROW EXECUTE FUNCTION "public"."set_catch_log_updated_at"();



CREATE OR REPLACE TRIGGER "validate_catch_species" BEFORE INSERT OR UPDATE OF "species_id" ON "public"."catch_logs" FOR EACH ROW EXECUTE FUNCTION "public"."validate_catch_species"();



ALTER TABLE ONLY "public"."catch_log_photos"
    ADD CONSTRAINT "catch_log_photos_catch_log_id_fkey" FOREIGN KEY ("catch_log_id") REFERENCES "public"."catch_logs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."catch_log_submissions"
    ADD CONSTRAINT "catch_log_submissions_log_id_fkey" FOREIGN KEY ("log_id") REFERENCES "public"."catch_logs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."catch_log_submissions"
    ADD CONSTRAINT "catch_log_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."catch_logs"
    ADD CONSTRAINT "catch_logs_species_id_fkey" FOREIGN KEY ("species_id") REFERENCES "public"."fish_species"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."catch_logs"
    ADD CONSTRAINT "catch_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE "public"."catch_log_photos" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."catch_log_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."catch_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."fish_species" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."begin_catch_photo_delete"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."begin_catch_photo_delete"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."begin_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_fingerprint" "text", "p_log_id" "uuid", "p_values" "jsonb", "p_photos" "jsonb", "p_attempt_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."begin_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_fingerprint" "text", "p_log_id" "uuid", "p_values" "jsonb", "p_photos" "jsonb", "p_attempt_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."claim_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid", "p_delete" boolean, "p_stale" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."claim_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid", "p_delete" boolean, "p_stale" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."expire_catch_submissions"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."expire_catch_submissions"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."fail_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."fail_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."finish_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."finish_catch_cleanup"("p_user_id" "uuid", "p_log_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."mark_catch_photo_uploaded"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."mark_catch_photo_uploaded"("p_user_id" "uuid", "p_log_id" "uuid", "p_photo_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."publish_catch_submission"("p_user_id" "uuid", "p_log_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."publish_catch_submission"("p_user_id" "uuid", "p_log_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."register_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."register_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."resolve_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."resolve_catch_submission"("p_user_id" "uuid", "p_submission_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_catch_log_updated_at"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."start_catch_processing"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."start_catch_processing"("p_user_id" "uuid", "p_submission_id" "uuid", "p_attempt_id" "uuid", "p_seconds" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."validate_catch_species"() FROM PUBLIC;



GRANT ALL ON TABLE "public"."catch_log_photos" TO "service_role";



GRANT ALL ON TABLE "public"."catch_log_submissions" TO "service_role";



GRANT ALL ON TABLE "public"."catch_logs" TO "service_role";



GRANT SELECT ON TABLE "public"."fish_species" TO "service_role";



GRANT SELECT,INSERT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."users" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "service_role";







