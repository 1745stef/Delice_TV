-- ═══════════════════════════════════════════════════════════════════════════
-- Bingo — à exécuter UNE FOIS dans Supabase (SQL Editor)
-- ═══════════════════════════════════════════════════════════════════════════

-- Contenu complet de chaque case. RLS activé SANS policy : invisible pour la clé
-- anon, seul le backend (clé service) y accède. Les joueurs ne peuvent donc pas
-- lire les cases cachées.
create table if not exists bingo_cells (
  position   int primary key,
  text       text,
  image_url  text,
  revealed   boolean not null default false,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table bingo_cells enable row level security;

-- Copie des cases RÉVÉLÉES seulement. Lisible par tous (c'est ce qui alimente le
-- temps réel côté joueur). Le backend y ajoute / retire une ligne à chaque
-- révélation / masquage.
create table if not exists bingo_public (
  position    int primary key,
  text        text,
  image_url   text,
  revealed_at timestamptz not null default now()
);
alter table bingo_public enable row level security;

drop policy if exists "bingo_public_read" on bingo_public;
create policy "bingo_public_read" on bingo_public
  for select to anon, authenticated using (true);

-- Active le temps réel (postgres_changes) sur bingo_public
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bingo_public'
  ) then
    alter publication supabase_realtime add table bingo_public;
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- v1.4.0 — Grille ouverte / fermée (une seule ligne, id = 1)
-- Lisible par tous + temps réel : c'est ce qui déclenche les confettis chez les joueurs.
-- ───────────────────────────────────────────────────────────────────────────
create table if not exists bingo_state (
  id         int primary key default 1 check (id = 1),
  active     boolean not null default false,
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into bingo_state (id, active) values (1, false) on conflict (id) do nothing;
alter table bingo_state enable row level security;

drop policy if exists "bingo_state_read" on bingo_state;
create policy "bingo_state_read" on bingo_state
  for select to anon, authenticated using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bingo_state'
  ) then
    alter publication supabase_realtime add table bingo_state;
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- v1.1.0 — Gages (un par ligne, par colonne et pour la diagonale)
-- ───────────────────────────────────────────────────────────────────────────

-- Tous les gages (clé : row-0…, col-0…, diag). RLS activé SANS policy : invisible
-- pour la clé anon, seul le backend y accède. Le joueur ne peut donc pas lire un gage
-- avant de l'avoir dévoilé.
create table if not exists bingo_gages (
  line_key    text primary key,
  text        text,
  image_url   text,
  revealed    boolean not null default false,
  revealed_at timestamptz,
  updated_by  text,
  updated_at  timestamptz not null default now()
);
alter table bingo_gages enable row level security;

-- Copie des gages DÉJÀ DÉVOILÉS seulement (lisible par tous + temps réel).
create table if not exists bingo_gages_public (
  line_key    text primary key,
  text        text,
  image_url   text,
  revealed_at timestamptz not null default now()
);
alter table bingo_gages_public enable row level security;

drop policy if exists "bingo_gages_public_read" on bingo_gages_public;
create policy "bingo_gages_public_read" on bingo_gages_public
  for select to anon, authenticated using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bingo_gages_public'
  ) then
    alter publication supabase_realtime add table bingo_gages_public;
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- v2.6.0 — Toupet suprême : une carte à part, indépendante de la grille
-- Les admins la déverrouillent ; le streamer la dévoile. Visible quand la grille est ouverte.
-- ───────────────────────────────────────────────────────────────────────────

-- Contenu + état (une seule ligne). RLS activé SANS policy : seul le serveur y accède,
-- donc le contenu reste secret tant qu'elle n'est pas dévoilée.
create table if not exists bingo_toupet (
  id          int primary key default 1 check (id = 1),
  text        text,
  image_url   text,
  unlocked    boolean not null default false,
  revealed    boolean not null default false,
  revealed_at timestamptz,
  updated_by  text,
  updated_at  timestamptz not null default now()
);
insert into bingo_toupet (id) values (1) on conflict do nothing;
alter table bingo_toupet enable row level security;

-- Copie lisible par tous + temps réel : l'état (déverrouillée ? dévoilée ?), et le contenu
-- SEULEMENT une fois dévoilée. Vidée à la fermeture de la grille.
create table if not exists bingo_toupet_public (
  id         int primary key default 1 check (id = 1),
  unlocked   boolean not null default false,
  revealed   boolean not null default false,
  text       text,
  image_url  text,
  updated_at timestamptz not null default now()
);
alter table bingo_toupet_public enable row level security;

drop policy if exists "bingo_toupet_public_read" on bingo_toupet_public;
create policy "bingo_toupet_public_read" on bingo_toupet_public
  for select to anon, authenticated using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bingo_toupet_public'
  ) then
    alter publication supabase_realtime add table bingo_toupet_public;
  end if;
end $$;
