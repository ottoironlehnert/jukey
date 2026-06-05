-- Sprint 6: player device authentication + atomic queue ops.

-- ---------------------------------------------------------------------
-- player_tokens: bearer tokens issued by an admin to a player device.
-- We only store the SHA-256 hash of the raw token — the raw value is shown
-- to the admin once at creation time.
-- ---------------------------------------------------------------------
create table public.player_tokens (
  id uuid primary key default uuid_generate_v4(),
  venue_id uuid not null references public.venues(id) on delete cascade,
  token_hash text not null,
  label text,                              -- e.g. "Main TV", "Behind bar"
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index idx_player_tokens_hash on public.player_tokens(token_hash);
create index idx_player_tokens_venue on public.player_tokens(venue_id);

-- ---------------------------------------------------------------------
-- venue_player_status: one row per venue, updated by the player on every
-- heartbeat. Used by ops to see which venues are live.
-- ---------------------------------------------------------------------
create table public.venue_player_status (
  venue_id uuid primary key references public.venues(id) on delete cascade,
  player_token_id uuid references public.player_tokens(id) on delete set null,
  current_queue_id uuid references public.queue(id) on delete set null,
  state text not null default 'idle',     -- idle | playing | paused
  last_heartbeat_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- generate_player_token(venue, label) → raw_token
-- Returns the un-hashed token (the only time it's visible). Caller must
-- store/display it to the admin and discard the value.
-- ---------------------------------------------------------------------
create or replace function public.generate_player_token(
  p_venue_id uuid,
  p_label    text default null
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw text;
  v_hash text;
begin
  -- 32 bytes of random, base64-url-ish encoding.
  v_raw := encode(gen_random_bytes(24), 'base64');
  v_raw := replace(replace(replace(v_raw, '+', '-'), '/', '_'), '=', '');
  v_hash := encode(digest(v_raw, 'sha256'), 'hex');

  insert into public.player_tokens (venue_id, token_hash, label)
  values (p_venue_id, v_hash, p_label);

  return v_raw;
end;
$$;

revoke execute on function public.generate_player_token(uuid, text) from public, anon, authenticated;
grant execute on function public.generate_player_token(uuid, text) to service_role;

-- ---------------------------------------------------------------------
-- validate_player_token(raw_token) → venue_id (or null)
-- Stamps last_seen_at on success. Caller uses the returned venue_id as
-- the trusted identity for subsequent ops.
-- ---------------------------------------------------------------------
create or replace function public.validate_player_token(p_token text)
returns table (token_id uuid, venue_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  if p_token is null or length(trim(p_token)) = 0 then
    return;
  end if;
  v_hash := encode(digest(p_token, 'sha256'), 'hex');

  return query
    update public.player_tokens
       set last_seen_at = now()
     where token_hash = v_hash and is_active = true
    returning id, public.player_tokens.venue_id;
end;
$$;

revoke execute on function public.validate_player_token(text) from public, anon, authenticated;
grant execute on function public.validate_player_token(text) to service_role;

-- ---------------------------------------------------------------------
-- revoke_player_token(token_id)
-- ---------------------------------------------------------------------
create or replace function public.revoke_player_token(p_token_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.player_tokens set is_active = false where id = p_token_id;
  return jsonb_build_object('ok', found);
end;
$$;

revoke execute on function public.revoke_player_token(uuid) from public, anon, authenticated;
grant execute on function public.revoke_player_token(uuid) to service_role;

-- ---------------------------------------------------------------------
-- claim_next_queue(venue) → top queued row, transitioned to 'playing'.
-- Atomically: locks the candidate row, flips status, stamps started_playing_at.
-- Idempotent in the sense that if a row is already 'playing' for the venue,
-- it returns that row instead of double-starting.
-- ---------------------------------------------------------------------
create or replace function public.claim_next_queue(p_venue_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current public.queue%rowtype;
  v_next    public.queue%rowtype;
  v_song    public.songs%rowtype;
begin
  -- If something is already playing, return it.
  select * into v_current
    from public.queue
   where venue_id = p_venue_id and status = 'playing'
   order by started_playing_at desc nulls last
   limit 1;
  if found then
    select * into v_song from public.songs where id = v_current.song_id;
    return jsonb_build_object(
      'ok', true,
      'already_playing', true,
      'queue_id', v_current.id,
      'song_external_id', v_song.external_id,
      'title', v_song.title,
      'artist', v_song.artist,
      'duration_seconds', v_song.duration_seconds,
      'thumbnail_url', v_song.thumbnail_url,
      'current_bid_cents', v_current.current_bid_cents
    );
  end if;

  -- Lock the top candidate so concurrent claim_next_queue calls don't
  -- both start it. `for update skip locked` keeps subsequent callers from
  -- waiting; they just see no row and return idle.
  select * into v_next
    from public.queue
   where venue_id = p_venue_id and status = 'queued'
   order by current_bid_cents desc, queued_at asc
   limit 1
   for update skip locked;

  if not found then
    return jsonb_build_object('ok', true, 'idle', true);
  end if;

  update public.queue
     set status = 'playing',
         started_playing_at = now()
   where id = v_next.id;

  select * into v_song from public.songs where id = v_next.song_id;

  return jsonb_build_object(
    'ok', true,
    'queue_id', v_next.id,
    'song_external_id', v_song.external_id,
    'title', v_song.title,
    'artist', v_song.artist,
    'duration_seconds', v_song.duration_seconds,
    'thumbnail_url', v_song.thumbnail_url,
    'current_bid_cents', v_next.current_bid_cents
  );
end;
$$;

revoke execute on function public.claim_next_queue(uuid) from public, anon, authenticated;
grant execute on function public.claim_next_queue(uuid) to service_role;

-- ---------------------------------------------------------------------
-- complete_playing(venue, queue_id)
--   Marks the row as 'played' if it's currently 'playing' and belongs to
--   the given venue. No-ops otherwise (returns ok=false).
-- ---------------------------------------------------------------------
create or replace function public.complete_playing(
  p_venue_id uuid,
  p_queue_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.queue
     set status = 'played',
         finished_at = now()
   where id = p_queue_id
     and venue_id = p_venue_id
     and status = 'playing';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_playing');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.complete_playing(uuid, uuid) from public, anon, authenticated;
grant execute on function public.complete_playing(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------
-- skip_playing(venue, queue_id) — for staff "skip" action in future
-- versions. Marks as 'skipped' instead of 'played'.
-- ---------------------------------------------------------------------
create or replace function public.skip_playing(
  p_venue_id uuid,
  p_queue_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.queue
     set status = 'skipped',
         finished_at = now()
   where id = p_queue_id
     and venue_id = p_venue_id
     and status in ('playing', 'queued');
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_active');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.skip_playing(uuid, uuid) from public, anon, authenticated;
grant execute on function public.skip_playing(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------
-- heartbeat_player(token_id, state, current_queue_id?)
-- ---------------------------------------------------------------------
create or replace function public.heartbeat_player(
  p_token_id        uuid,
  p_state           text,
  p_current_queue_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_venue_id uuid;
begin
  select venue_id into v_venue_id
    from public.player_tokens
   where id = p_token_id and is_active = true;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;

  insert into public.venue_player_status (
    venue_id, player_token_id, state, current_queue_id, last_heartbeat_at, updated_at
  ) values (
    v_venue_id, p_token_id, p_state, p_current_queue_id, now(), now()
  )
  on conflict (venue_id) do update
     set player_token_id   = excluded.player_token_id,
         state             = excluded.state,
         current_queue_id  = excluded.current_queue_id,
         last_heartbeat_at = now(),
         updated_at        = now();

  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.heartbeat_player(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.heartbeat_player(uuid, text, uuid) to service_role;
