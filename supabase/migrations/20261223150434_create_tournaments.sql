-- Tournaments, and the account isolation pattern for every later table:
-- RLS per operation, plus only the grants the app needs (new tables need explicit grants to be reachable at all).

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null constraint tournaments_name_valid check (name = btrim(name) and char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create index tournaments_owner_id_created_at_idx on public.tournaments (owner_id, created_at desc);

alter table public.tournaments enable row level security;

create policy "Organizers read their own tournaments"
  on public.tournaments for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "Organizers create their own tournaments"
  on public.tournaments for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- Clients may set only the name; the database fills in the owner and the date.
-- Update and delete stay closed until a feature needs them.
revoke all on table public.tournaments from anon, authenticated;
grant select on table public.tournaments to authenticated;
grant insert (name) on table public.tournaments to authenticated;
