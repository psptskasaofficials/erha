-- Add isolated rate limiting for public KITAPANDU landing leads.
-- The same DDL was applied directly to the connected Supabase project on 2026-12-05.
create table if not exists public.landing_lead_rate_limits (
  key_hash text not null,
  window_start timestamptz not null,
  hit_count integer not null default 0 check (hit_count >= 0),
  primary key (key_hash, window_start)
);

alter table public.landing_lead_rate_limits enable row level security;
revoke all on table public.landing_lead_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.landing_lead_rate_limits to service_role;

create or replace function public.consume_landing_lead_rate_limit(
  p_key_hash text,
  p_window_start timestamptz,
  p_limit integer
) returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_key_hash is null or length(p_key_hash) < 32 or p_limit < 1 or p_limit > 20 then
    raise exception 'invalid rate limit arguments';
  end if;

  insert into public.landing_lead_rate_limits (key_hash, window_start, hit_count)
  values (p_key_hash, p_window_start, 1)
  on conflict (key_hash, window_start)
  do update set hit_count = public.landing_lead_rate_limits.hit_count + 1
  returning hit_count into v_count;

  return v_count;
end;
$$;

revoke all on function public.consume_landing_lead_rate_limit(text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.consume_landing_lead_rate_limit(text, timestamptz, integer) to service_role;
