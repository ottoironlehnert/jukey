-- Enable Realtime broadcast for queue changes.
-- The customer (/v/[slug]) and player apps both subscribe via postgres_changes.
-- Wrapped in DO so re-applying is a no-op if the table is already in the publication.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queue'
  ) then
    execute 'alter publication supabase_realtime add table public.queue';
  end if;
end$$;
