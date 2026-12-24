-- Tournament participants. The database itself enforces the name rules, uniqueness and the limit of 16,
-- so simultaneous writes cannot get around them. S-03 must also close these writes once a tournament starts.

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name text not null constraint participants_name_valid check (
    name = btrim(name) and name is nfc normalized and char_length(name) between 1 and 30
  ),
  created_at timestamptz not null default now()
);

-- Also serves lookups by tournament and the cascade from tournaments.
create unique index participants_tournament_id_name_key on public.participants (tournament_id, lower(name));

create function public.enforce_participants_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Lock first, count in a separate statement: only then does the count see rows committed while waiting.
  perform pg_advisory_xact_lock(hashtextextended(new.tournament_id::text, 0));
  if (select count(*) from public.participants where tournament_id = new.tournament_id) >= 16 then
    raise exception 'participants_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_participants_limit() from public, anon, authenticated;

create trigger participants_limit
  before insert on public.participants
  for each row execute function public.enforce_participants_limit();

alter table public.participants enable row level security;

create policy "Organizers read participants of their own tournaments"
  on public.participants for select to authenticated
  using (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ));

create policy "Organizers add participants to their own tournaments"
  on public.participants for insert to authenticated
  with check (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ));

create policy "Organizers rename participants of their own tournaments"
  on public.participants for update to authenticated
  using (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ));

create policy "Organizers remove participants of their own tournaments"
  on public.participants for delete to authenticated
  using (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ));

-- A participant can be renamed, but never moved to another tournament.
revoke all on table public.participants from anon, authenticated;
grant select, delete on table public.participants to authenticated;
grant insert (tournament_id, name) on table public.participants to authenticated;
grant update (name) on table public.participants to authenticated;
