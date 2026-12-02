-- Knowledge Vault (PBI-018). Berkas PDF disimpan langsung di database (maks. 4 MB)
-- supaya akses unduhnya tetap melewati pengecekan login.
create table vault_documents (
  id text primary key,
  title text not null check (length(title) between 1 and 300),
  abstract text not null default '',
  category text not null,
  year int not null check (year between 1990 and 2100),
  author text not null,
  tags text[] not null default '{}',
  status text not null default 'Draft' check (status in ('Draft', 'In Review', 'Verified')),
  link_url text,
  file_name text,
  file_size int,
  file_data bytea,
  is_sample boolean not null default false,
  created_by int references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vault_documents_category on vault_documents (category);
create index vault_documents_updated on vault_documents (updated_at desc);
