-- Which days of the request the covering resident is actually working.
-- Empty means nobody has picked the days yet. Safe to run more than once.
alter table requests add column if not exists cover_dates date[] not null default '{}';
