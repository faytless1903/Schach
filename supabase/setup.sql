-- Schachcoach: eine Zeile je Dokument (Partie, Einstellungen, Trainingsstand)
create table if not exists public.chess_docs (
  user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  id         text        not null check (length(id) <= 80),
  data       jsonb       not null check (pg_column_size(data) < 500000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.chess_docs enable row level security;
drop policy if exists "chess lesen" on public.chess_docs;
drop policy if exists "chess anlegen" on public.chess_docs;
drop policy if exists "chess aendern" on public.chess_docs;
drop policy if exists "chess loeschen" on public.chess_docs;
create policy "chess lesen"    on public.chess_docs for select to authenticated using (user_id = (select auth.uid()));
create policy "chess anlegen"  on public.chess_docs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "chess aendern"  on public.chess_docs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "chess loeschen" on public.chess_docs for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.chess_docs from anon;
grant select, insert, update, delete on public.chess_docs to authenticated;
