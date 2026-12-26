-- Deleting a tournament, together with its participants and matches, which go by cascade.
-- Clients get this function instead of the delete grant: a plain delete would skip the name and could deadlock
-- with a participant being added.

-- `p_name` confirms the deletion of a started tournament; before the start it is ignored.
-- Security definer, because clients cannot delete tournaments directly. It bypasses RLS, so it has to check the owner itself.
create function public.delete_tournament(p_tournament_id uuid, p_name text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tournament public.tournaments;
begin
  -- The same locks in the same order as in start_tournament, because the opposite order can deadlock.
  perform 1 from public.tournaments
    where id = p_tournament_id and owner_id = (select auth.uid())
    for no key update;
  if not found then
    raise exception 'tournament_not_found' using errcode = 'P0001';
  end if;
  perform 1 from public.participants where tournament_id = p_tournament_id order by id for update;
  perform pg_advisory_xact_lock(hashtextextended(p_tournament_id::text, 0));

  -- Read only now: another device may have started the tournament while this one was waiting.
  select * into v_tournament from public.tournaments where id = p_tournament_id;
  if v_tournament.started_at is not null
    and lower(normalize(btrim(p_name), nfc)) is distinct from lower(normalize(v_tournament.name, nfc))
  then
    raise exception 'tournament_name_mismatch' using errcode = 'P0001';
  end if;

  delete from public.tournaments where id = p_tournament_id;
end;
$$;

revoke all on function public.delete_tournament(uuid, text) from public, anon, authenticated;
grant execute on function public.delete_tournament(uuid, text) to authenticated;
