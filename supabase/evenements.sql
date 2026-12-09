-- ============================================================
--  Module 5 — Journal des événements de la boutique
-- ------------------------------------------------------------
--  À exécuter APRÈS schema.sql, dans Supabase → SQL Editor → Run.
--  Chaque visite, clic ou commande ajoute UNE ligne ici, et le
--  dashboard l'affiche en direct (Supabase Realtime).
-- ============================================================

create table if not exists evenements (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  type        text not null,   -- 'visite', 'clic', 'commande', 'erreur'
  page        text,            -- ex. '/', '/dashboard', '/vercel'
  detail      text             -- ex. 'Commande #42 — 39.80 €'
);

alter table evenements enable row level security;

-- Même choix assumé que pour orders : site sans login, fausse data
create policy "lecture publique evenements"
  on evenements for select using (true);
create policy "insertion publique evenements"
  on evenements for insert with check (true);

-- Le dashboard "écoute" cette table en direct
alter publication supabase_realtime add table evenements;
