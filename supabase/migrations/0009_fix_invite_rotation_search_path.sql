-- PHASE 2A follow-up of the App Store release gate
-- (see docs/APP_STORE_RELEASE_PROGRESS.md, Session 6 — 2026-11-29).
--
-- WHY THIS EXISTS
-- "Reset invite link" (Family Tree → Invite) failed on the live project
-- every time. Malcolm saw it on his iPhone on 2026-11-29.
--
-- Root cause: on Supabase the pgcrypto extension (which provides
-- gen_random_bytes) is installed in the schema "extensions", not
-- "public". 0007's revoke_and_rotate_invite() is SECURITY DEFINER and
-- pins `set search_path = public` (correct practice), so inside it
-- gen_random_bytes cannot be found:
--     ERROR: function gen_random_bytes(integer) does not exist
-- 0007's backfill and column default were not affected because they ran
-- with the normal search_path, which includes "extensions".
-- The local access tests missed it because they installed pgcrypto into
-- public; supabase/tests/auth_stub.sql now mirrors Supabase's layout,
-- and the tests fail without this migration and pass with it.
--
-- THE FIX
-- Re-create the same function with search_path = public, extensions.
-- The body, the membership check and the permissions are unchanged.
-- (Postgres ignores a schema in search_path that does not exist, so
-- this also works on a database that keeps pgcrypto in public.)
--
-- This migration is ADDITIVE and touches no data: no table, column,
-- row or policy changes. It is safe to run more than once. It does not
-- edit 0007; it replaces the function definition, as migrations do.

create or replace function public.revoke_and_rotate_invite(p_family_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  new_token text;
begin
  if not public.is_family_member(p_family_id) then
    raise exception 'Not authorized for this family';
  end if;

  new_token := lower(encode(gen_random_bytes(24), 'hex'));
  update families
  set invite_token = new_token,
      invite_code = null,
      invite_revoked_at = null
  where id = p_family_id;

  return new_token;
end;
$$;

revoke all on function public.revoke_and_rotate_invite(uuid) from public;
grant execute on function public.revoke_and_rotate_invite(uuid) to authenticated;
