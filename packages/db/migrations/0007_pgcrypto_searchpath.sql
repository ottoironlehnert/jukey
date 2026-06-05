-- Fix: pgcrypto lives in the `extensions` schema on Supabase Cloud, so any
-- function with `set search_path = public` couldn't resolve gen_random_bytes
-- / digest. Recreate the two affected functions with extensions in the path.

create or replace function public.generate_player_token(
  p_venue_id uuid,
  p_label    text default null
) returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_raw text;
  v_hash text;
begin
  v_raw := encode(gen_random_bytes(24), 'base64');
  v_raw := replace(replace(replace(v_raw, '+', '-'), '/', '_'), '=', '');
  v_hash := encode(digest(v_raw, 'sha256'), 'hex');

  insert into public.player_tokens (venue_id, token_hash, label)
  values (p_venue_id, v_hash, p_label);

  return v_raw;
end;
$$;

create or replace function public.validate_player_token(p_token text)
returns table (token_id uuid, venue_id uuid)
language plpgsql
security definer
set search_path = public, extensions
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
