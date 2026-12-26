-- The result of a match, null until it is played. The standings are never stored: the app counts them from the matches.

-- A check also passes when it evaluates to null, so only matches_result_complete stops a result with one score missing.
alter table public.matches
  add column first_score smallint,
  add column second_score smallint,
  add constraint matches_result_complete check (num_nulls(first_score, second_score) in (0, 2)),
  add constraint matches_result_in_range check (first_score between 0 and 999 and second_score between 0 and 999),
  add constraint matches_result_not_draw check (first_score <> second_score);

-- Saving a result is a plain update of one row. It locks only that match and waits for nothing else, so it cannot
-- deadlock with delete_tournament, which reaches the matches last.
create policy "Organizers save results of their own tournaments"
  on public.matches for update to authenticated
  using (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = (select auth.uid())
  ));

-- Only the result: the schedule itself never changes.
grant update (first_score, second_score) on table public.matches to authenticated;
