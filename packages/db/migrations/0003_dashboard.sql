-- Sprint 3: venue dashboard plumbing.
-- 1. Auto-create a public.profiles row whenever a new auth.users row appears.
-- 2. Add a join_code column to venues + a function that lets an authenticated
--    user redeem the code to become a venue owner.
-- 3. Fix the recursive RLS policy on venue_users so dashboard reads don't loop.

-- ---------------------------------------------------------------------
-- 1. Auto-profile trigger.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------
-- 2. Venue join code (self-signup of owners).
-- ---------------------------------------------------------------------
alter table public.venues
  add column if not exists join_code text;

-- Generate a 10-char base32-ish code with no ambiguous characters.
create or replace function public.gen_join_code()
returns text
language plpgsql
as $$
declare
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text := '';
  v_i int;
begin
  for v_i in 1..10 loop
    v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
  end loop;
  return v_code;
end;
$$;

-- Backfill any existing rows.
update public.venues
   set join_code = public.gen_join_code()
 where join_code is null;

-- Going forward: default to a fresh code on insert.
alter table public.venues
  alter column join_code set default public.gen_join_code();

alter table public.venues
  alter column join_code set not null;

create unique index if not exists idx_venues_join_code on public.venues(join_code);

-- claim_venue: insert a venue_users row for the calling user.
-- Idempotent: if already a member, returns ok=true without raising.
-- Default role is 'owner' (first redemption) so the first claimant runs the
-- place; subsequent redemptions stay 'owner' too. Admins can demote via DB
-- if needed.
create or replace function public.claim_venue(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_venue   public.venues%rowtype;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if p_code is null or length(trim(p_code)) = 0 then
    return jsonb_build_object('ok', false, 'error', 'code_required');
  end if;

  select * into v_venue
    from public.venues
   where upper(join_code) = upper(trim(p_code));
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;

  insert into public.venue_users (venue_id, user_id, role)
  values (v_venue.id, v_user_id, 'owner')
  on conflict (venue_id, user_id) do nothing;

  return jsonb_build_object(
    'ok', true,
    'venue_id', v_venue.id,
    'venue_slug', v_venue.slug,
    'venue_name', v_venue.name
  );
end;
$$;

revoke execute on function public.claim_venue(text) from public, anon;
grant execute on function public.claim_venue(text) to authenticated, service_role;

-- regenerate_join_code: admin-only via service role.
create or replace function public.regenerate_join_code(p_venue_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_code text := public.gen_join_code();
begin
  update public.venues set join_code = v_new_code where id = p_venue_id;
  return v_new_code;
end;
$$;

revoke execute on function public.regenerate_join_code(uuid) from public, anon, authenticated;
grant execute on function public.regenerate_join_code(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 3. Fix recursive RLS on venue_users.
-- ---------------------------------------------------------------------
create or replace function public.user_is_venue_member(p_venue_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.venue_users
    where venue_id = p_venue_id and user_id = auth.uid()
  );
$$;

drop policy if exists "venue members read venue_users" on public.venue_users;
create policy "venue members read venue_users" on public.venue_users
  for select using (
    user_id = auth.uid() or public.user_is_venue_member(venue_id)
  );
