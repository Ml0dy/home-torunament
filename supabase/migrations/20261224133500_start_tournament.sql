-- Starting a tournament: the schedule is saved once, together with the start, and from then on the roster is frozen.
-- Clients can only read matches; `start_tournament` is the only way to write them.

-- Null until the tournament starts. Clients have no grant to set it.
alter table public.tournaments add column started_at timestamptz;

-- Lets a match point only at participants of its own tournament.
alter table public.participants add constraint participants_tournament_id_id_key unique (tournament_id, id);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  round smallint not null constraint matches_round_valid check (round >= 1),
  position smallint not null constraint matches_position_valid check (position >= 1),
  first_participant_id uuid not null,
  second_participant_id uuid not null,
  constraint matches_players_differ check (first_participant_id <> second_participant_id),
  constraint matches_tournament_id_round_position_key unique (tournament_id, round, position),
  constraint matches_first_participant_fkey foreign key (tournament_id, first_participant_id)
    references public.participants (tournament_id, id) on delete cascade,
  constraint matches_second_participant_fkey foreign key (tournament_id, second_participant_id)
    references public.participants (tournament_id, id) on delete cascade
);

create unique index matches_tournament_id_pair_key on public.matches (
  tournament_id,
  least(first_participant_id, second_participant_id),
  greatest(first_participant_id, second_participant_id)
);

alter table public.matches enable row level security;

create policy "Organizers read matches of their own tournaments"
  on public.matches for select to authenticated
  using (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ));

revoke all on table public.matches from anon, authenticated;
grant select on table public.matches to authenticated;

-- A policy is not enough here: it sees the state from the beginning of the statement, so a write that waited
-- for a simultaneous start would still pass.
create function public.freeze_started_roster()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_row public.participants := case when tg_op = 'DELETE' then old else new end;
begin
  -- The same lock as in enforce_participants_limit and start_tournament; the check must be a separate statement.
  perform pg_advisory_xact_lock(hashtextextended(v_row.tournament_id::text, 0));
  -- When a tournament or an account is being deleted, the tournament is already gone and the cascade may go on.
  if exists (select 1 from public.tournaments where id = v_row.tournament_id and started_at is not null) then
    raise exception 'tournament_already_started' using errcode = 'P0001';
  end if;
  return v_row;
end;
$$;

revoke all on function public.freeze_started_roster() from public, anon, authenticated;

-- Triggers run in alphabetical order: this one before participants_limit, so a started tournament is never "full".
create trigger participants_freeze
  before insert or update or delete on public.participants
  for each row execute function public.freeze_started_roster();

-- `p_matches` is an array of {round, position, first, second}. The app draws the schedule; this function accepts it
-- only if it is complete and made for exactly the current roster.
-- Security definer, because clients must not write matches or started_at directly. It bypasses RLS,
-- so it has to check the owner itself.
create function public.start_tournament(p_tournament_id uuid, p_matches jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_players integer;
begin
  -- Locks are taken in the same order everywhere, because the opposite can deadlock. The tournament row comes first,
  -- as when a tournament or an account is deleted.
  perform 1 from public.tournaments
    where id = p_tournament_id and owner_id = (select auth.uid())
    for no key update;
  if not found then
    raise exception 'tournament_not_found' using errcode = 'P0001';
  end if;

  -- Then the participants and the advisory lock, as in a rename or a removal.
  perform 1 from public.participants where tournament_id = p_tournament_id order by id for update;
  perform pg_advisory_xact_lock(hashtextextended(p_tournament_id::text, 0));

  if exists (select 1 from public.tournaments where id = p_tournament_id and started_at is not null) then
    raise exception 'tournament_already_started' using errcode = 'P0001';
  end if;

  select count(*) into v_players from public.participants where tournament_id = p_tournament_id;
  if v_players < 3 then
    raise exception 'participants_too_few' using errcode = 'P0001';
  end if;

  begin
    if exists (
      select 1
      from (select id from public.participants where tournament_id = p_tournament_id) roster
      full join (
        select distinct player.id
        from jsonb_to_recordset(p_matches) as m (first uuid, second uuid)
        cross join lateral (values (m.first), (m.second)) as player (id)
      ) scheduled on scheduled.id = roster.id
      where roster.id is null or scheduled.id is null
    ) then
      raise exception 'roster_changed' using errcode = 'P0001';
    end if;

    insert into public.matches (tournament_id, round, position, first_participant_id, second_participant_id)
    select p_tournament_id, m.round, m.position, m.first, m.second
    from jsonb_to_recordset(p_matches) as m (round smallint, position smallint, first uuid, second uuid);
  exception
    -- Malformed values, a repeated pair or place, or a player against themselves.
    when data_exception or integrity_constraint_violation then
      raise exception 'schedule_invalid' using errcode = 'P0001';
  end;

  -- No pair repeats, so this number of matches means that everyone plays everyone. This number of rounds, with nobody
  -- playing twice in one, leaves room only for full rounds, so with an odd number of players everyone pauses once.
  if (select count(*) from public.matches where tournament_id = p_tournament_id) <> v_players * (v_players - 1) / 2
    or (select max(round) from public.matches where tournament_id = p_tournament_id) <> v_players - 1 + v_players % 2
    or exists (
      select 1
      from public.matches m
      cross join lateral (values (m.first_participant_id), (m.second_participant_id)) as player (id)
      where m.tournament_id = p_tournament_id
      group by m.round, player.id
      having count(*) > 1
    )
  then
    raise exception 'schedule_invalid' using errcode = 'P0001';
  end if;

  update public.tournaments set started_at = now() where id = p_tournament_id;
end;
$$;

revoke all on function public.start_tournament(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.start_tournament(uuid, jsonb) to authenticated;
