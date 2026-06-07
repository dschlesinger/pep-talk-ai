-- Session scoring lifecycle.
-- ---------------------------------------------------------------------------
-- A session row used to be written only after the agent finished scoring, so a
-- session that was still being scored didn't exist in the table and never
-- appeared in History. The agent now writes the row as soon as the call ends
-- (status 'scoring') and updates it once scoring completes ('complete') or
-- fails ('failed'), so in-progress sessions show up immediately.
--
-- Existing rows default to 'complete' (they were only ever written post-scoring).
alter table public.sessions
  add column status text not null default 'complete'
  check (status in ('scoring', 'complete', 'failed'));
