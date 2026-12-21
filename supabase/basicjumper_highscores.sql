-- Basic Jumper: topplistan. Ligger i Supabase-projektet "cityguess".
create table public.basicjumper_highscores (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 16),
  score integer not null check (score between 1 and 200000),
  meters integer not null check (meters between 0 and 100000),
  stars integer not null check (stars between 0 and 20000),
  seconds integer not null check (seconds between 1 and 7200),
  -- Rimlighetskontroll: 1 poäng per meter, 10 per stjärna, och ingen klättrar fortare än raketen
  constraint basicjumper_summa check (score = meters + stars * 10),
  constraint basicjumper_fart check (meters <= seconds * 12 + 60),
  constraint basicjumper_stjarnor check (stars <= meters / 2 + 5)
);
create index basicjumper_highscores_score_idx on public.basicjumper_highscores (score desc, created_at);
alter table public.basicjumper_highscores enable row level security;
create policy "Alla kan läsa topplistan" on public.basicjumper_highscores for select to anon, authenticated using (true);
create policy "Alla kan spara ett resultat" on public.basicjumper_highscores for insert to anon, authenticated with check (true);
revoke all on public.basicjumper_highscores from anon, authenticated;
grant select, insert on public.basicjumper_highscores to anon, authenticated;
