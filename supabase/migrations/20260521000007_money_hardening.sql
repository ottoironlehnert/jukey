-- Sprint A (SPEC-PROD §3.1) — money flow hardening.
--   1. processed_webhooks  — primary-keyed by Stripe event.id for idempotent webhook delivery.
--   2. reconcile_user_balance(uuid) — recompute balance from transactions, return any drift.
--   3. money_summary(period_start, period_end) — daily-totals view used by /admin/money.

-- ---------------------------------------------------------------------
-- 1. processed_webhooks
--   Insert event.id BEFORE the side effects. Insert collision = duplicate
--   delivery; caller no-ops. Combined with grant_credits' existing
--   idempotency check (by payment_intent), we get belt-and-suspenders:
--   either layer alone prevents double-credit, both together is robust to
--   any single failure mode.
-- ---------------------------------------------------------------------
create table public.processed_webhooks (
  event_id     text primary key,
  event_type   text not null,
  processed_at timestamptz not null default now(),
  metadata     jsonb
);

create index idx_processed_webhooks_processed_at on public.processed_webhooks(processed_at desc);

-- mark_webhook_processed: inserts if new, returns ok=false if already processed.
create or replace function public.mark_webhook_processed(
  p_event_id   text,
  p_event_type text,
  p_metadata   jsonb default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.processed_webhooks (event_id, event_type, metadata)
  values (p_event_id, p_event_type, p_metadata)
  on conflict (event_id) do nothing;

  if not found then
    return jsonb_build_object('ok', false, 'duplicate', true);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.mark_webhook_processed(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.mark_webhook_processed(text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------
-- 2. reconcile_user_balance(user_id)
--   Recomputes the balance from ALL credit-affecting transactions:
--     credit_purchase  (+)
--     bid_spend        (-, stored as negative)
--     outbid_refund    (+)
--     admin_refund     (+)
--   Returns {expected, actual, drift, ok}. drift = expected - actual.
--   ok = (drift == 0).
-- ---------------------------------------------------------------------
create or replace function public.reconcile_user_balance(p_user_id uuid)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_expected integer;
  v_actual   integer;
begin
  -- The convention across the app: amount_cents carries the user's net
  -- balance delta. So a simple sum is the expected balance.
  select coalesce(sum(amount_cents), 0)::int into v_expected
    from public.transactions
   where user_id = p_user_id
     and type in ('credit_purchase', 'bid_spend', 'outbid_refund', 'admin_refund');

  select credit_balance_cents into v_actual
    from public.profiles
   where id = p_user_id;
  if v_actual is null then
    return jsonb_build_object('ok', false, 'error', 'profile_not_found');
  end if;

  return jsonb_build_object(
    'ok', v_expected = v_actual,
    'user_id', p_user_id,
    'expected_cents', v_expected,
    'actual_cents', v_actual,
    'drift_cents', v_expected - v_actual
  );
end;
$$;

revoke execute on function public.reconcile_user_balance(uuid) from public, anon, authenticated;
grant execute on function public.reconcile_user_balance(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 3. money_summary(period_start, period_end)
--   Single-row aggregates across the whole platform. Cheap enough to call
--   per-page-render. /admin/money displays.
-- ---------------------------------------------------------------------
create or replace function public.money_summary(
  p_period_start timestamptz,
  p_period_end   timestamptz
) returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_credits_purchased  integer;
  v_bid_spend          integer;
  v_outbid_refunds     integer;
  v_admin_refunds      integer;
  v_user_count         integer;
  v_venue_count        integer;
  v_unique_bidders     integer;
begin
  select coalesce(sum(amount_cents), 0)::int into v_credits_purchased
    from public.transactions
   where type = 'credit_purchase'
     and created_at >= p_period_start and created_at < p_period_end;

  -- bid_spend is stored as a negative number; flip the sign so the caller
  -- sees a positive "money flowed to platform" value.
  select coalesce(sum(-amount_cents), 0)::int into v_bid_spend
    from public.transactions
   where type = 'bid_spend'
     and created_at >= p_period_start and created_at < p_period_end;

  select coalesce(sum(amount_cents), 0)::int into v_outbid_refunds
    from public.transactions
   where type = 'outbid_refund'
     and created_at >= p_period_start and created_at < p_period_end;

  select coalesce(sum(amount_cents), 0)::int into v_admin_refunds
    from public.transactions
   where type = 'admin_refund'
     and created_at >= p_period_start and created_at < p_period_end;

  select count(distinct user_id)::int into v_unique_bidders
    from public.transactions
   where type = 'bid_spend'
     and created_at >= p_period_start and created_at < p_period_end;

  select count(*)::int into v_user_count   from public.profiles;
  select count(*)::int into v_venue_count  from public.venues where is_active = true;

  return jsonb_build_object(
    'period_start', p_period_start,
    'period_end',   p_period_end,
    'credits_purchased_cents', v_credits_purchased,
    'bid_spend_cents',         v_bid_spend,
    'outbid_refunds_cents',    v_outbid_refunds,
    'admin_refunds_cents',     v_admin_refunds,
    'net_gross_cents',         v_bid_spend - v_outbid_refunds,
    'unique_bidders',          v_unique_bidders,
    'total_users',             v_user_count,
    'active_venues',           v_venue_count
  );
end;
$$;

revoke execute on function public.money_summary(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.money_summary(timestamptz, timestamptz) to service_role;
