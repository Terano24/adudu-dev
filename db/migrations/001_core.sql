-- Data inti SenaFlow: pengguna, backlog, sprint, board, DoD, komentar, review, notifikasi.

create table users (
  id serial primary key,
  username text not null unique,
  name text not null,
  role text not null check (role in ('Admin/PO', 'Anggota Tim', 'Alumni Reviewer')),
  division text,
  -- Nama yang dipakai di kolom assignee card/backlog, untuk notifikasi "saya di-assign".
  assignee_name text,
  password_hash text not null,
  tour_completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table login_attempts (
  id bigserial primary key,
  username text not null,
  ip text,
  success boolean not null,
  at timestamptz not null default now()
);
create index login_attempts_recent on login_attempts (username, at);

create table epics (
  id text primary key,
  title text not null,
  goal text,
  sprint int,
  position int not null default 0
);

create table sprints (
  id int primary key,
  name text not null,
  start_date date not null,
  end_date date not null,
  goal text,
  check (end_date >= start_date)
);

create table backlog_items (
  id text primary key,
  epic_id text references epics (id) on delete set null,
  title text not null,
  priority text not null check (priority in ('Must', 'Should', 'Could', 'Won''t')),
  points int not null check (points > 0),
  sprint_id int references sprints (id) on delete set null,
  status text not null default 'To Do' check (status in ('To Do', 'In Progress', 'Review', 'Done')),
  owner text,
  division text,
  acceptance jsonb not null default '[]',
  depends_on jsonb not null default '[]',
  rank int,
  created_at timestamptz not null default now()
);

create table cards (
  id text primary key,
  pbi_id text references backlog_items (id) on delete set null,
  title text not null,
  description text not null default '',
  column_name text not null check (column_name in ('To Do', 'In Progress', 'Review', 'Done')),
  division text,
  assignee text,
  points int not null default 5 check (points > 0),
  priority text not null default 'Must',
  deadline date,
  created_by int references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

-- Setiap perpindahan status beserta waktunya (dipakai riwayat card dan burndown).
create table card_events (
  id bigserial primary key,
  card_id text not null references cards (id) on delete cascade,
  from_column text,
  to_column text not null,
  actor_id int references users (id) on delete set null,
  actor_name text,
  at timestamptz not null default now()
);
create index card_events_card on card_events (card_id, at);

create table card_dependencies (
  card_id text not null references cards (id) on delete cascade,
  depends_on_id text not null references cards (id) on delete cascade,
  primary key (card_id, depends_on_id),
  check (card_id <> depends_on_id)
);

create table dod_items (
  id text primary key,
  text text not null,
  position int not null
);

create table dod_checks (
  card_id text not null references cards (id) on delete cascade,
  item_id text not null references dod_items (id) on delete cascade,
  checked_by_name text not null,
  checked_by_role text,
  at timestamptz not null default now(),
  primary key (card_id, item_id)
);

create table approvals (
  id bigserial primary key,
  card_id text not null references cards (id) on delete cascade,
  decision text not null check (decision in ('approved', 'revision')),
  reason text not null,
  actor_id int references users (id) on delete set null,
  actor_username text,
  actor_name text not null,
  actor_role text,
  at timestamptz not null default now(),
  -- Keputusan yang masih berlaku untuk siklus Review saat ini.
  is_current boolean not null default true
);
create index approvals_card on approvals (card_id, at);

-- Komentar berthread untuk card dan run telemetri.
create table comments (
  id bigserial primary key,
  target_type text not null check (target_type in ('card', 'run')),
  target_id text not null,
  parent_id bigint references comments (id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  time_sec numeric,
  lap int,
  author_id int references users (id) on delete set null,
  author_username text,
  author_name text not null,
  author_role text,
  created_at timestamptz not null default now()
);
create index comments_target on comments (target_type, target_id, created_at);

-- Satu reviewer satu review per card/run.
create table reviews (
  id bigserial primary key,
  target_type text not null check (target_type in ('card', 'run')),
  target_id text not null,
  reviewer_id int not null references users (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  note text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (target_type, target_id, reviewer_id)
);

create table notifications (
  id bigserial primary key,
  user_id int not null references users (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text not null,
  actor_name text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user on notifications (user_id, created_at desc);
