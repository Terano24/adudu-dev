-- Run telemetri tersimpan (mode Replay). Sampel disimpan utuh per run sebagai JSONB.
create table telemetry_runs (
  id text primary key,
  name text not null,
  vehicle_id text not null,
  circuit text,
  driver text,
  lap_length_km numeric not null check (lap_length_km > 0),
  started_at timestamptz not null,
  duration_sec numeric not null,
  lap_count int not null default 0,
  sample_count int not null,
  rate_hz numeric,
  source text not null default 'simulation' check (source in ('simulation', 'recorded')),
  created_by int references users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table telemetry_samples (
  run_id text primary key references telemetry_runs (id) on delete cascade,
  samples jsonb not null
);
