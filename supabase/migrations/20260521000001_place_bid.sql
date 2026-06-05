-- Sprint 2: place_bid + grant_credits atomic functions.
--
-- BIDDING MODEL — per-song auction:
--   A given (venue, song) occupies at most ONE row in `queue` while status='queued'.
--   First bid creates the row. Subsequent bids on the same song "outbid" the
--   previous holder: the prior bidder's credits are refunded in full, the queue
--   row's user_id and current_bid_cents are updated, and the prior bids on that
--   row are flagged is_outbid=true in the audit table.
--
-- Functions are SECURITY DEFINER so they can debit/credit profiles regardless
-- of caller RLS. EXECUTE is REVOKED from anon/authenticated — only the service
-- role (via the Next.js /api routes) may call them. This keeps business-rule
-- enforcement on the server.

-- ---------------------------------------------------------------------
-- place_bid(user, venue, song_external_id, bid_cents, min_required, staff_code?)
--   - min_required: server-computed floor or outbid-threshold. The function
--     asserts bid_cents >= min_required as a defence-in-depth check; the
--     server is expected to compute this from pricing.computeFloor /
--     minOutbidCents.
--   - Returns jsonb {ok, queue_id?, outbid?, error?, min_required?}.
-- ---------------------------------------------------------------------
create or replace function public.place_bid(
  p_user_id            uuid,
  p_venue_id           uuid,
  p_song_external_id   text,
  p_bid_cents          integer,
  p_min_required       integer,
  p_staff_code         text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_venue          public.venues%rowtype;
  v_song_id        uuid;
  v_song_artist    text;
  v_song_banned    boolean;
  v_existing       public.queue%rowtype;
  v_user_credits   integer;
  v_staff_code_id  uuid;
  v_new_queue_id   uuid;
  v_outbid         boolean := false;
  v_min_outbid     integer;
begin
  if p_bid_cents is null or p_bid_cents < 50 then
    return jsonb_build_object('ok', false, 'error', 'bid_too_small');
  end if;
  if p_min_required is null or p_min_required < 50 then
    return jsonb_build_object('ok', false, 'error', 'min_required_invalid');
  end if;

  -- 1. Venue must exist and be active. Take a row lock so concurrent bids
  --    on the same venue serialise.
  select * into v_venue
    from public.venues
   where id = p_venue_id and is_active = true
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'venue_not_found');
  end if;

  if p_bid_cents > v_venue.max_bid_cents then
    return jsonb_build_object('ok', false, 'error', 'bid_above_max');
  end if;

  -- 2. Song must already be in the catalog (search/ingest path puts it there).
  select id, artist, banned_globally
    into v_song_id, v_song_artist, v_song_banned
    from public.songs
   where external_id = p_song_external_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'song_not_found');
  end if;
  if v_song_banned then
    return jsonb_build_object('ok', false, 'error', 'song_banned_globally');
  end if;

  -- 3. Blocklists (song-level and artist-level).
  if exists (
    select 1 from public.venue_song_blocklist
     where venue_id = p_venue_id and song_id = v_song_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'song_blocked_at_venue');
  end if;
  if exists (
    select 1 from public.venue_artist_blocklist
     where venue_id = p_venue_id
       and lower(artist) = lower(v_song_artist)
  ) then
    return jsonb_build_object('ok', false, 'error', 'artist_blocked_at_venue');
  end if;

  -- 4. Staff code (optional, silently ignored if invalid).
  if p_staff_code is not null and length(trim(p_staff_code)) > 0 then
    select id into v_staff_code_id
      from public.staff_codes
     where venue_id = p_venue_id
       and upper(code) = upper(trim(p_staff_code))
       and is_active = true;
  end if;

  -- 5. Lock bidder's profile + check balance.
  select credit_balance_cents into v_user_credits
    from public.profiles
   where id = p_user_id
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'profile_not_found');
  end if;
  if v_user_credits < p_bid_cents then
    return jsonb_build_object('ok', false, 'error', 'insufficient_credits',
                              'balance', v_user_credits);
  end if;

  -- 6. Try to find an existing queued row for this (venue, song).
  select * into v_existing
    from public.queue
   where venue_id = p_venue_id
     and song_id  = v_song_id
     and status   = 'queued'
   for update;

  if found then
    -- Outbid path.
    v_outbid := true;

    -- Same user can re-raise their own bid (must clear at least min_required).
    -- Different user must clear computed outbid threshold (also passed via min_required).
    if p_bid_cents < p_min_required then
      return jsonb_build_object('ok', false, 'error', 'below_min_required',
                                'min_required', p_min_required,
                                'current_top', v_existing.current_bid_cents);
    end if;

    if v_existing.user_id <> p_user_id then
      -- Refund the displaced bidder.
      update public.profiles
         set credit_balance_cents = credit_balance_cents + v_existing.current_bid_cents,
             updated_at = now()
       where id = v_existing.user_id;

      insert into public.transactions
        (user_id, venue_id, queue_id, type, amount_cents)
      values
        (v_existing.user_id, p_venue_id, v_existing.id,
         'outbid_refund', v_existing.current_bid_cents);

      update public.bids
         set is_outbid = true
       where queue_id = v_existing.id
         and is_outbid = false;
    end if;

    update public.queue
       set user_id           = p_user_id,
           current_bid_cents = p_bid_cents,
           staff_code_id     = coalesce(v_staff_code_id, staff_code_id)
     where id = v_existing.id;

    v_new_queue_id := v_existing.id;
  else
    -- New row.
    if p_bid_cents < p_min_required then
      return jsonb_build_object('ok', false, 'error', 'below_floor',
                                'min_required', p_min_required);
    end if;

    insert into public.queue
      (venue_id, song_id, user_id, staff_code_id,
       current_bid_cents, original_bid_cents, status)
    values
      (p_venue_id, v_song_id, p_user_id, v_staff_code_id,
       p_bid_cents, p_bid_cents, 'queued')
    returning id into v_new_queue_id;
  end if;

  -- 7. Debit the new bidder and record bid + transaction.
  update public.profiles
     set credit_balance_cents = credit_balance_cents - p_bid_cents,
         updated_at = now()
   where id = p_user_id;

  insert into public.bids (queue_id, user_id, amount_cents)
  values (v_new_queue_id, p_user_id, p_bid_cents);

  insert into public.transactions
    (user_id, venue_id, queue_id, type, amount_cents,
     stripe_payment_intent_id, stripe_transfer_id, metadata)
  values
    (p_user_id, p_venue_id, v_new_queue_id, 'bid_spend', -p_bid_cents,
     null, null, jsonb_build_object('outbid', v_outbid));

  return jsonb_build_object(
    'ok', true,
    'queue_id', v_new_queue_id,
    'outbid', v_outbid,
    'new_top_cents', p_bid_cents
  );
end;
$$;

-- ---------------------------------------------------------------------
-- grant_credits(user, amount, stripe_payment_intent_id, idempotency_key)
--   Called from the Stripe webhook on checkout.session.completed.
--   Idempotent: if a transaction with the same stripe_payment_intent_id
--   already exists, no-op.
-- ---------------------------------------------------------------------
create or replace function public.grant_credits(
  p_user_id        uuid,
  p_amount_cents   integer,
  p_payment_intent text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_count integer;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    return jsonb_build_object('ok', false, 'error', 'amount_invalid');
  end if;
  if p_payment_intent is null or length(p_payment_intent) = 0 then
    return jsonb_build_object('ok', false, 'error', 'payment_intent_required');
  end if;

  -- Idempotency: same payment_intent ⇒ already credited.
  select count(*) into v_existing_count
    from public.transactions
   where type = 'credit_purchase'
     and stripe_payment_intent_id = p_payment_intent;
  if v_existing_count > 0 then
    return jsonb_build_object('ok', true, 'idempotent', true);
  end if;

  update public.profiles
     set credit_balance_cents = credit_balance_cents + p_amount_cents,
         updated_at = now()
   where id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'profile_not_found');
  end if;

  insert into public.transactions
    (user_id, type, amount_cents, stripe_payment_intent_id)
  values
    (p_user_id, 'credit_purchase', p_amount_cents, p_payment_intent);

  return jsonb_build_object('ok', true);
end;
$$;

-- Lock down EXECUTE — only the service role (used by Next.js /api routes) can call.
revoke execute on function public.place_bid(uuid, uuid, text, integer, integer, text) from public;
revoke execute on function public.grant_credits(uuid, integer, text) from public;
revoke execute on function public.place_bid(uuid, uuid, text, integer, integer, text) from anon;
revoke execute on function public.grant_credits(uuid, integer, text) from anon;
revoke execute on function public.place_bid(uuid, uuid, text, integer, integer, text) from authenticated;
revoke execute on function public.grant_credits(uuid, integer, text) from authenticated;
grant execute on function public.place_bid(uuid, uuid, text, integer, integer, text) to service_role;
grant execute on function public.grant_credits(uuid, integer, text) to service_role;
