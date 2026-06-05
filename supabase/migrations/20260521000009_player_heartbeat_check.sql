-- Sprint B (SPEC-PROD §4.2) — heartbeat staleness lookup.
--
-- stale_player_venues(threshold) returns one row per active venue along
-- with its last_heartbeat_at and opening_hours. Filtering by current
-- local time happens in JS (the cron endpoint) because tz math on JSONB
-- is brittle.

create or replace function public.stale_player_venues(
  p_threshold interval default interval '2 minutes'
) returns table (
  venue_id uuid,
  slug text,
  name text,
  timezone text,
  opening_hours jsonb,
  last_heartbeat_at timestamptz,
  current_queue_id uuid,
  state text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    v.id,
    v.slug,
    v.name,
    v.timezone,
    v.opening_hours,
    s.last_heartbeat_at,
    s.current_queue_id,
    s.state
  from public.venues v
  left join public.venue_player_status s on s.venue_id = v.id
  where v.is_active = true
    and (s.last_heartbeat_at is null or s.last_heartbeat_at < now() - p_threshold)
  order by s.last_heartbeat_at asc nulls first;
$$;

revoke execute on function public.stale_player_venues(interval) from public, anon, authenticated;
grant execute on function public.stale_player_venues(interval) to service_role;
