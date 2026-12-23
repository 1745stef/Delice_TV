-- ═══════════════════════════════════════════════════════════════════════════
-- Delice_TV — comptes, groupes et droits
-- À exécuter dans Supabase (SQL Editor). Sans danger si relancé : il ne recrée
-- et ne recopie que ce qui manque, et ne touche JAMAIS aux tables de Pool Olympique.
-- (Les tables du Bingo restent dans supabase_bingo.sql.)
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) Table des inscrits Delice (séparée de la table « users » de Pool Olympique)
create table if not exists delice_users (
  id                   uuid primary key default gen_random_uuid(),
  username             text not null unique,
  password_hash        text not null,
  temp_password_hash   text,
  must_change_password boolean not null default false,
  is_superadmin        boolean not null default false,
  display_name         text,
  avatar_type          text not null default 'letter' check (avatar_type in ('letter', 'upload', 'url')),
  avatar_url           text,
  avatar_url_external  text,
  avatar_color         text default '#7a1020',
  avatar_text_color    text default '#f3d97a',
  created_at           timestamptz default now()
);

-- 2) Groupes (modulables : on en ajoute au besoin dans Gestion)
create table if not exists delice_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  color       text default '#d4af37',
  created_at  timestamptz default now()
);

-- 3) Qui est dans quel groupe (une personne peut être dans plusieurs groupes)
create table if not exists delice_user_groups (
  user_id  uuid not null references delice_users(id)  on delete cascade,
  group_id uuid not null references delice_groups(id) on delete cascade,
  added_at timestamptz default now(),
  primary key (user_id, group_id)
);

-- 4) Ce que chaque groupe voit à l'écran (modules)
create table if not exists delice_group_modules (
  group_id   uuid not null references delice_groups(id) on delete cascade,
  module_key text not null,
  primary key (group_id, module_key)
);

-- 5) Réglages (taille de la grille du Bingo, …)
create table if not exists delice_settings (
  key   text primary key,
  value text not null
);

-- Sécurité : RLS activé SANS policy → invisibles pour la clé « anon »,
-- seul le backend (clé service) y accède.
alter table delice_users         enable row level security;
alter table delice_groups        enable row level security;
alter table delice_user_groups   enable row level security;
alter table delice_group_modules enable row level security;
alter table delice_settings      enable row level security;

-- 6) Groupes de départ (créés seulement s'ils n'existent pas ; modifiables ensuite dans Gestion)
do $$
declare gid uuid;
begin
  if not exists (select 1 from delice_groups where name = 'Admins') then
    insert into delice_groups (name, description, color)
      values ('Admins', 'Préparent la grille et les gages', '#c8182b') returning id into gid;
    insert into delice_group_modules (group_id, module_key) values (gid, 'bingo.admin');
  end if;

  if not exists (select 1 from delice_groups where name = 'Streamer') then
    insert into delice_groups (name, description, color)
      values ('Streamer', 'Celui qui joue au Bingo', '#d4af37') returning id into gid;
    insert into delice_group_modules (group_id, module_key) values (gid, 'bingo.stream'), (gid, 'twitch');
  end if;

  if not exists (select 1 from delice_groups where name = 'Joueurs') then
    insert into delice_groups (name, description, color)
      values ('Joueurs', 'Rôle à définir plus tard', '#8a6a2a') returning id into gid;
    -- aucun droit pour l'instant : à définir plus tard dans Gestion
  end if;
end $$;

-- Le profil n'est plus un droit de groupe : toute personne connectée peut modifier le sien.
-- (Nettoyage de l'ancien droit « profile » si le script 2.0.0 avait été exécuté.)
delete from delice_group_modules where module_key = 'profile';

-- La section « Paramètres du streamer » a été retirée : on nettoie l'ancien droit s'il avait été coché.
delete from delice_group_modules where module_key = 'settings.streamer';

-- 7) COPIE des 3 comptes depuis « users » (mêmes identifiants, mêmes mots de passe)
insert into delice_users (
  id, username, password_hash, temp_password_hash, must_change_password,
  avatar_type, avatar_url, avatar_url_external, avatar_color, avatar_text_color, created_at
)
select
  id, username, password_hash, temp_password_hash, coalesce(must_change_password, false),
  coalesce(avatar_type, 'letter'), avatar_url, avatar_url_external,
  coalesce(avatar_color, '#7a1020'), coalesce(avatar_text_color, '#f3d97a'), coalesce(created_at, now())
from users
where id in (
  '0a032b27-3902-4b34-83b0-6cede934d23e'::uuid,
  'de06919e-1e11-49b0-84e1-b958de0982a4'::uuid,
  'ec43e8cc-b82d-4208-870d-9434c9e149d0'::uuid
)
on conflict do nothing;

-- 8) Super admin : toi
update delice_users set is_superadmin = true
where id = '0a032b27-3902-4b34-83b0-6cede934d23e'::uuid;

-- 9) Vérification : tu dois voir 3 lignes, et is_superadmin = true pour la première
select id, username, is_superadmin, created_at from delice_users order by is_superadmin desc, username;

-- ───────────────────────────────────────────────────────────────────────────
-- v2.2.0 — Son OBS : relais temps réel « un admin déclenche, le streamer joue »
-- Chaque ligne = un ordre « joue le son ». Lisible par tous (rien de sensible) ;
-- seul le backend peut en ajouter. Le navigateur du streamer l'écoute en direct.
-- ───────────────────────────────────────────────────────────────────────────
create table if not exists obs_events (
  id         bigint generated always as identity primary key,
  sound      text not null default 'default',
  created_by text,
  created_at timestamptz not null default now()
);
alter table obs_events enable row level security;

drop policy if exists "obs_events_read" on obs_events;
create policy "obs_events_read" on obs_events
  for select to anon, authenticated using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'obs_events'
  ) then
    alter publication supabase_realtime add table obs_events;
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- v2.5.0 — Sondage « Quel gage pour le toupet suprême ? »
-- ───────────────────────────────────────────────────────────────────────────

-- État du sondage (une seule ligne). Lisible en temps réel : elle sert uniquement à prévenir les écrans
-- que « ça a changé » (statut, manche, compteur de version). Aucun gage ni aucun vote n'y figure.
create table if not exists delice_poll (
  id         int primary key default 1 check (id = 1),
  status     text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  title      text not null default 'Quel gage pour le toupet suprême ?',
  round      int  not null default 1,
  version    int  not null default 0,
  opened_at  timestamptz,
  closed_at  timestamptz,
  updated_by text,
  updated_at timestamptz default now()
);
insert into delice_poll (id) values (1) on conflict do nothing;

-- Les 4 gages proposés (positions 0 à 3). Invisibles pour la clé « anon » : seul le serveur les lit,
-- et il ne les montre aux votants qu'une fois le vote préparé puis ouvert.
create table if not exists delice_poll_options (
  position   int primary key check (position between 0 and 3),
  text       text,
  image_url  text,
  updated_by text,
  updated_at timestamptz default now()
);

-- Les votes : une personne = une ligne (donc un seul vote, modifiable). Jamais exposés publiquement.
create table if not exists delice_poll_votes (
  user_id         uuid primary key references delice_users(id) on delete cascade,
  option_position int  not null check (option_position between 0 and 3),
  voted_at        timestamptz not null default now()
);

alter table delice_poll         enable row level security;
alter table delice_poll_options enable row level security;
alter table delice_poll_votes   enable row level security;

drop policy if exists "delice_poll_read" on delice_poll;
create policy "delice_poll_read" on delice_poll
  for select to anon, authenticated using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'delice_poll'
  ) then
    alter publication supabase_realtime add table delice_poll;
  end if;
end $$;
