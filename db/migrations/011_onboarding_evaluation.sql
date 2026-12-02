-- Onboarding anggota baru dan arsip evaluasi (PBI-020).

create table onboarding_steps (
  id serial primary key,
  title text not null check (length(title) between 1 and 200),
  description text not null default '',
  -- Tautan di dalam aplikasi (mis. /board) atau dokumen Vault yang wajib dibaca.
  link_path text check (link_path is null or link_path like '/%'),
  doc_id text references vault_documents (id) on delete set null,
  position int not null,
  created_at timestamptz not null default now()
);

create table onboarding_progress (
  user_id int not null references users (id) on delete cascade,
  step_id int not null references onboarding_steps (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, step_id)
);

create table retrospectives (
  id serial primary key,
  title text not null check (length(title) between 1 and 200),
  sprint_id int references sprints (id) on delete set null,
  event_date date not null,
  went_well text not null default '',
  to_improve text not null default '',
  created_by int references users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table retro_actions (
  id serial primary key,
  retro_id int not null references retrospectives (id) on delete cascade,
  text text not null check (length(text) between 1 and 300),
  card_id text references cards (id) on delete set null,
  position int not null default 0
);

create table lessons (
  id serial primary key,
  title text not null check (length(title) between 1 and 200),
  body text not null,
  tags text[] not null default '{}',
  created_by int references users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Langkah onboarding bawaan; Admin/PO bisa mengubah, menambah, dan mengurutkannya.
insert into onboarding_steps (title, description, link_path, position) values
  ('Kenali tim dan peran', 'Pelajari peran Admin/PO, Anggota Tim, dan Alumni Reviewer serta cara kerja tim di panduan pengguna.', '/panduan', 1),
  ('Baca dokumen wajib di Vault', 'Buka dokumen terverifikasi di Knowledge Vault, terutama yang sesuai divisi Anda.', '/vault?status=Verified', 2),
  ('Coba Board', 'Buka Board, lihat card sprint berjalan, dan pelajari aturan Definition of Done.', '/board', 3),
  ('Lihat telemetri', 'Buka hasil run kendaraan dan pelajari cara membaca grafik per sensor.', '/telemetry', 4);
