-- Sprint 4: admin RPCs for refunds and payouts.

-- ---------------------------------------------------------------------
-- admin_refund(user, amount, reason, queue_id?)
--   Credits the user's profile and writes an audit transaction. Idempotency
--   is the admin's job — no natural key prevents double-issue.
-- ---------------------------------------------------------------------
create or replace function public.admin_refund(
  p_user_id      uuid,
  p_amount_cents integer,
  p_reason       text,
  p_queue_id     uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    return jsonb_build_object('ok', false, 'error', 'amount_invalid');
  end if;

  update public.profiles
     set credit_balance_cents = credit_balance_cents + p_amount_cents,
         updated_at = now()
   where id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'profile_not_found');
  end if;

  insert into public.transactions
    (user_id, queue_id, type, amount_cents, metadata)
  values
    (p_user_id, p_queue_id, 'admin_refund', p_amount_cents,
     jsonb_build_object('reason', p_reason));

  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.admin_refund(uuid, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_refund(uuid, integer, text, uuid) to service_role;

-- ---------------------------------------------------------------------
-- compute_payout(venue, period_start, period_end)
--   Pure read — returns the breakdown without writing anything. The admin UI
--   uses this for the "preview" step before committing.
-- ---------------------------------------------------------------------
create or replace function public.compute_payout(
  p_venue_id      uuid,
  p_period_start  timestamptz,
  p_period_end    timestamptz
) returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_venue            public.venues%rowtype;
  v_gross_cents      integer := 0;
  v_refund_cents     integer := 0;
  v_net_cents        integer;
  v_share_venue      numeric;
  v_share_staff      numeric;
  v_venue_share      integer;
  v_staff_kickback   integer;
  v_platform_share   integer;
begin
  select * into v_venue from public.venues where id = p_venue_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'venue_not_found');
  end if;

  select coalesce(sum(-amount_cents), 0)::int into v_gross_cents
    from public.transactions
   where venue_id = p_venue_id
     and type = 'bid_spend'
     and created_at >= p_period_start
     and created_at <  p_period_end;

  select coalesce(sum(amount_cents), 0)::int into v_refund_cents
    from public.transactions
   where venue_id = p_venue_id
     and type = 'outbid_refund'
     and created_at >= p_period_start
     and created_at <  p_period_end;

  v_net_cents := v_gross_cents - v_refund_cents;

  if v_venue.is_pilot then
    v_share_venue := 1.0;        -- pilot venues keep 100%
    v_share_staff := 0.0;
  else
    v_share_venue := v_venue.rev_share_venue;
    v_share_staff := v_venue.rev_share_bartender;
  end if;

  v_venue_share    := floor(v_net_cents * v_share_venue)::int;
  v_staff_kickback := floor(v_net_cents * v_share_staff)::int;
  v_platform_share := v_net_cents - v_venue_share - v_staff_kickback;

  return jsonb_build_object(
    'ok', true,
    'gross_cents', v_gross_cents,
    'refund_cents', v_refund_cents,
    'net_cents', v_net_cents,
    'venue_share_cents', v_venue_share,
    'staff_kickback_cents', v_staff_kickback,
    'platform_share_cents', v_platform_share,
    'is_pilot', v_venue.is_pilot
  );
end;
$$;

revoke execute on function public.compute_payout(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.compute_payout(uuid, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------
-- create_payout(venue, period_start, period_end)
--   Same calculation as compute_payout, but writes a venue_payouts row in
--   status='pending'. Refuses if a payout already exists that overlaps the
--   period — admins should not double-pay.
-- ---------------------------------------------------------------------
create or replace function public.create_payout(
  p_venue_id      uuid,
  p_period_start  timestamptz,
  p_period_end    timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_breakdown jsonb;
  v_payout_id uuid;
begin
  if p_period_end <= p_period_start then
    return jsonb_build_object('ok', false, 'error', 'period_invalid');
  end if;

  -- Cheap overlap check: any existing payout whose window intersects.
  if exists (
    select 1 from public.venue_payouts
     where venue_id = p_venue_id
       and tstzrange(period_start, period_end) && tstzrange(p_period_start, p_period_end)
  ) then
    return jsonb_build_object('ok', false, 'error', 'period_overlaps_existing');
  end if;

  v_breakdown := public.compute_payout(p_venue_id, p_period_start, p_period_end);
  if (v_breakdown ->> 'ok')::boolean is distinct from true then
    return v_breakdown;
  end if;

  insert into public.venue_payouts
    (venue_id, period_start, period_end,
     gross_cents, fees_cents, licensing_cents,
     venue_share_cents, staff_kickback_cents, platform_share_cents,
     status)
  values
    (p_venue_id, p_period_start, p_period_end,
     (v_breakdown ->> 'gross_cents')::int, 0, 0,
     (v_breakdown ->> 'venue_share_cents')::int,
     (v_breakdown ->> 'staff_kickback_cents')::int,
     (v_breakdown ->> 'platform_share_cents')::int,
     'pending')
  returning id into v_payout_id;

  return v_breakdown || jsonb_build_object('payout_id', v_payout_id);
end;
$$;

revoke execute on function public.create_payout(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.create_payout(uuid, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------
-- mark_payout_paid(payout_id, stripe_transfer_id?)
--   Lets the admin mark a pending payout as paid (e.g. after running the
--   Stripe transfer manually). Idempotent — only updates pending rows.
-- ---------------------------------------------------------------------
create or replace function public.mark_payout_paid(
  p_payout_id uuid,
  p_stripe_transfer_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.venue_payouts
     set status = 'paid',
         paid_at = now(),
         stripe_transfer_id = coalesce(p_stripe_transfer_id, stripe_transfer_id)
   where id = p_payout_id
     and status = 'pending';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'payout_not_found_or_not_pending');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.mark_payout_paid(uuid, text) from public, anon, authenticated;
grant execute on function public.mark_payout_paid(uuid, text) to service_role;
