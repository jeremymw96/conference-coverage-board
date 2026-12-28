-- Remembers which conference names the chiefs have combined. Safe to run more than once.
create table if not exists conference_aliases (
  alias_key  text primary key,        -- normalized spelling, see conferenceKey() in src/lib/conferences.ts
  canonical  text not null,           -- the name the board shows
  created_by text,
  created_at timestamptz not null default now()
);
alter table conference_aliases enable row level security;
