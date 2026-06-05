-- Sprint A (SPEC-PROD §3.2) — RLS hardening.
--
-- Many tables added in later migrations were missing RLS. With RLS enabled
-- but no policies, anon and authenticated callers see NOTHING — which is
-- exactly what we want for these (admin-only via service role).
--
-- We then add the minimal set of permissive policies needed for the
-- customer-facing flow to work (songs.public read for the queue display).

-- ---------------------------------------------------------------------
-- Sensitive: enable RLS, no policies. service_role bypasses RLS, so the
-- Next.js admin routes still work; anon + authenticated get zero rows.
-- ---------------------------------------------------------------------
alter table public.player_tokens         enable row level security;
alter table public.venue_player_status   enable row level security;
alter table public.processed_webhooks    enable row level security;
alter table public.venue_payouts         enable row level security;
alter table public.pricing_audit         enable row level security;
alter table public.staff_codes           enable row level security;
alter table public.venue_song_blocklist  enable row level security;
alter table public.venue_artist_blocklist enable row level security;

-- ---------------------------------------------------------------------
-- songs needs to be readable so the queue display can join song details
-- (title/artist/thumbnail) from the customer-facing page. There's nothing
-- sensitive on this table — it's a catalog cache.
-- ---------------------------------------------------------------------
alter table public.songs enable row level security;

drop policy if exists "songs are publicly readable" on public.songs;
create policy "songs are publicly readable" on public.songs
  for select using (true);

-- ---------------------------------------------------------------------
-- bids: the audit trail. Currently RLS-enabled but with no SELECT policy.
-- A bidder should be able to see their own bid history (for receipts), so
-- add a permissive self-read policy.
-- ---------------------------------------------------------------------
drop policy if exists "users read own bids" on public.bids;
create policy "users read own bids" on public.bids
  for select using (user_id = auth.uid());
