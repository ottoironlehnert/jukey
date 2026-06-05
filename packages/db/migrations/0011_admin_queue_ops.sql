-- Sprint C (SPEC-PROD §5.1) — admin queue operations.
--
-- admin_skip_queue: marks a queued/playing row as 'skipped' AND refunds the
-- customer in full as an admin_refund. Used when an operator needs to pull
-- a song mid-night (offensive, mistake, technical glitch).
--
-- admin_block_song: convenience for "block this song at this venue AND
-- skip any currently-active row of it" — common after a customer or staff
-- complaint about a specific track.

create or replace function public.admin_skip_queue(
  p_venue_id uuid,
  p_queue_id uuid,
  p_reason   text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.queue%rowtype;
begin
  select * into v_row
    from public.queue
   where id = p_queue_id
     and venue_id = p_venue_id
     and status in ('queued', 'playing')
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_active');
  end if;

  update public.queue
     set status = 'skipped',
         finished_at = now()
   where id = p_queue_id;

  update public.profiles
     set credit_balance_cents = credit_balance_cents + v_row.current_bid_cents,
         updated_at = now()
   where id = v_row.user_id;

  insert into public.transactions
    (user_id, venue_id, queue_id, type, amount_cents, metadata)
  values
    (v_row.user_id, p_venue_id, p_queue_id, 'admin_refund', v_row.current_bid_cents,
     jsonb_build_object('reason', coalesce(p_reason, 'admin_skip'), 'kind', 'skip_refund'));

  return jsonb_build_object(
    'ok', true,
    'refunded_cents', v_row.current_bid_cents,
    'refunded_user_id', v_row.user_id
  );
end;
$$;

revoke execute on function public.admin_skip_queue(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_skip_queue(uuid, uuid, text) to service_role;

create or replace function public.admin_block_song(
  p_venue_id   uuid,
  p_song_id    uuid,
  p_reason     text default null,
  p_blocked_by uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queue_id uuid;
  v_skipped  int := 0;
begin
  insert into public.venue_song_blocklist (venue_id, song_id, reason, blocked_by)
  values (p_venue_id, p_song_id, p_reason, p_blocked_by)
  on conflict do nothing;

  for v_queue_id in
    select id from public.queue
     where venue_id = p_venue_id
       and song_id = p_song_id
       and status in ('queued', 'playing')
  loop
    perform public.admin_skip_queue(
      p_venue_id, v_queue_id,
      'blocked at venue: ' || coalesce(p_reason, 'no reason')
    );
    v_skipped := v_skipped + 1;
  end loop;

  return jsonb_build_object('ok', true, 'skipped_count', v_skipped);
end;
$$;

revoke execute on function public.admin_block_song(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_block_song(uuid, uuid, text, uuid) to service_role;
