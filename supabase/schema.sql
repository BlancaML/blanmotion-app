-- Daily & Life Hub: the Phase 2 database (Supabase Postgres).
--
-- How to use: Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
-- It's safe to run again: everything uses "if not exists" / "or replace".
--
-- Security: every table has Row Level Security (RLS) switched on. A signed-in person can only
-- read and change rows whose user_id is their own Supabase user id (auth.uid()). The app's
-- ALLOWED_EMAILS list decides who may sign in at all.

-- ---------- Profiles (one per signed-in person, created automatically) ----------

create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  name       text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, coalesce(new.email, ''), new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Habits ----------

create table if not exists public.habits (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null,
  icon         text not null default '✅',
  target       text,
  points       integer not null default 10 check (points between 0 and 1000),
  days_of_week text not null default '0123456',
  archived     boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists habits_user_idx on public.habits (user_id);

create table if not exists public.habit_logs (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id   bigint not null references public.habits (id) on delete cascade,
  date       date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, date)
);
create index if not exists habit_logs_user_date_idx on public.habit_logs (user_id, date);

-- ---------- Planner (your own items + events synced from Google / Apple) ----------

create table if not exists public.planner_items (
  id                   bigint generated always as identity primary key,
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title                text not null,
  category             text not null,
  date                 date not null,
  start_time           text check (start_time ~ '^\d{2}:\d{2}$'),
  end_time             text check (end_time ~ '^\d{2}:\d{2}$'),
  location             text,
  notes                text,
  done                 boolean not null default false,
  created_at           timestamptz not null default now(),
  external_calendar_id bigint,
  external_uid         text,
  external_label       text,
  external_color       text,
  -- An event synced from two calendars (same UID) is only stored once. NULLs never clash.
  unique (user_id, external_uid)
);
create index if not exists planner_items_user_date_idx on public.planner_items (user_id, date);
-- Dinner Reservations: 'pending' until you've booked a table, then 'booked'. NULL for every other event.
alter table public.planner_items add column if not exists booking_status text;
alter table public.planner_items drop constraint if exists planner_items_booking_status_check;
alter table public.planner_items add constraint planner_items_booking_status_check check (booking_status in ('pending', 'booked'));
-- Older dinners get a status from their note ("✅ Booked …" → booked, otherwise pending).
update public.planner_items
   set booking_status = case when notes like '%✅ Booked%' then 'booked' else 'pending' end
 where category = 'dinner' and external_uid is null and booking_status is null;

-- ---------- Weekly ideas ----------

create table if not exists public.recommendations (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('meal', 'book', 'place')),
  title         text not null,
  description   text not null,
  tag           text,
  favorite      boolean not null default false,
  shown         boolean not null default false,
  last_shown_at timestamptz,
  recipe_json   jsonb
);
create index if not exists recommendations_user_idx on public.recommendations (user_id, kind);

-- ---------- Points ----------

create table if not exists public.points_ledger (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source      text not null,
  ref_key     text not null,
  points      integer not null,
  description text not null,
  date        date not null,
  created_at  timestamptz not null default now(),
  unique (user_id, ref_key)
);
create index if not exists points_user_date_idx on public.points_ledger (user_id, date);

-- ---------- Quotes (shared by everyone, read-only) ----------

create table if not exists public.quotes (
  id     bigint generated always as identity primary key,
  text   text not null unique,
  author text not null,
  mood   text not null
);

insert into public.quotes (text, author, mood) values
  ('Nature does not hurry, yet everything is accomplished.', 'Lao Tzu', 'calm'),
  ('Adopt the pace of nature: her secret is patience.', 'Ralph Waldo Emerson', 'calm'),
  ('Rest is not idleness.', 'John Lubbock', 'calm'),
  ('Go confidently in the direction of your dreams.', 'Henry David Thoreau', 'energized'),
  ('Begin at once to live.', 'Seneca', 'energized'),
  ('Well done is better than well said.', 'Benjamin Franklin', 'energized'),
  ('The journey of a thousand miles begins with one step.', 'Lao Tzu', 'focused'),
  ('It does not matter how slowly you go as long as you do not stop.', 'Confucius', 'focused'),
  ('Concentrate every minute on doing what''s in front of you.', 'Marcus Aurelius', 'focused'),
  ('Be kind, for everyone you meet is fighting a hard battle.', 'Ian Maclaren', 'gentle'),
  ('This too shall pass.', 'Persian proverb', 'gentle'),
  ('Fall seven times, stand up eight.', 'Japanese proverb', 'gentle')
on conflict (text) do nothing;

-- ---------- Saved places (Region → Country → City) ----------

create table if not exists public.places (
  id               bigint generated always as identity primary key,
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null,
  region           text,
  country          text,
  city             text not null,
  category         text not null,
  rating           integer not null check (rating between 1 and 5),
  notes            text,
  maps_url         text,
  google_place_id  text,
  price_range      text check (price_range in ('$', '$$', '$$$', '$$$$')),
  booking_platform text check (booking_platform in ('google', 'thefork', 'sevenrooms', 'phone')),
  booking_url      text,
  phone            text,
  email            text,
  created_at       timestamptz not null default now()
);
create index if not exists places_user_geo_idx on public.places (user_id, region, country, city);
-- Only the categories the app knows (keep in sync with PLACE_CATEGORIES in src/lib/places.ts).
alter table public.places drop constraint if exists places_category_check;
alter table public.places add constraint places_category_check check (
  category in ('restaurant', 'cafe', 'bar', 'sight', 'museum', 'park', 'beach', 'shop', 'ski_resort', 'other')
);
-- Set from the planner when you mark a dinner here as booked / pending.
alter table public.places add column if not exists booking_status text;
alter table public.places drop constraint if exists places_booking_status_check;
alter table public.places add constraint places_booking_status_check check (booking_status in ('pending', 'booked'));
-- ❤️ Favourite Places vs ✨ Wishlist. Every place saved before this existed is a favourite.
alter table public.places add column if not exists status text not null default 'favorite';
alter table public.places drop constraint if exists places_status_check;
alter table public.places add constraint places_status_check check (status in ('favorite', 'wishlist'));

-- ---------- What's in my fridge ----------

create table if not exists public.fridge_items (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index if not exists fridge_items_user_name_idx on public.fridge_items (user_id, lower(name));

-- ---------- Trips + packing lists ----------

create table if not exists public.trips (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(name) between 1 and 80),
  city       text not null check (length(city) between 1 and 60),
  country    text,
  region     text,
  start_date date not null,
  end_date   date not null,
  notes      text check (length(notes) <= 1000),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists trips_user_start_idx on public.trips (user_id, start_date);

create table if not exists public.trip_items (
  id      bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id bigint not null references public.trips (id) on delete cascade,
  text    text not null check (length(text) between 1 and 80),
  packed  boolean not null default false
);
create index if not exists trip_items_trip_idx on public.trip_items (trip_id);

-- ---------- Connected calendars + Google tokens ----------

create table if not exists public.connected_calendars (
  id             bigint generated always as identity primary key,
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind           text not null check (kind in ('google', 'ics')),
  external_id    text not null,
  label          text not null,
  color          text not null,
  enabled        boolean not null default true,
  last_synced_at timestamptz,
  last_error     text,
  created_at     timestamptz not null default now(),
  unique (user_id, kind, external_id)
);

-- Saved at Google sign-in, used only on the server to read your Google calendars.
create table if not exists public.google_tokens (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  access_token  text,
  refresh_token text,
  expires_at    timestamptz,
  updated_at    timestamptz not null default now()
);

-- ---------- Settings ----------

create table if not exists public.user_settings (
  user_id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  llm_provider       text not null default 'demo' check (llm_provider in ('demo', 'claude', 'openai', 'gemini')),
  alert_in_app       boolean not null default true,
  alert_browser      boolean not null default false,
  alert_email_digest boolean not null default false,
  alert_days_ahead   integer not null default 7,
  calendar_token     text unique,
  updated_at         timestamptz not null default now()
);
-- Your time zone as your browser last reported it ("Europe/Madrid"), for "today" and the calendar feed.
alter table public.user_settings add column if not exists time_zone text;
alter table public.user_settings drop constraint if exists user_settings_time_zone_check;
alter table public.user_settings add constraint user_settings_time_zone_check check (time_zone is null or length(time_zone) <= 64);

-- ---------- Row Level Security: "you only see your own rows" ----------

alter table public.profiles enable row level security;
drop policy if exists "Own profile" on public.profiles;
create policy "Own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

do $$
declare
  t text;
begin
  foreach t in array array[
    'habits', 'habit_logs', 'planner_items', 'recommendations', 'points_ledger', 'places',
    'fridge_items', 'connected_calendars', 'google_tokens', 'user_settings', 'trips', 'trip_items'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Own rows" on public.%I', t);
    execute format(
      'create policy "Own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t
    );
  end loop;
end;
$$;

alter table public.quotes enable row level security;
drop policy if exists "Anyone signed in can read quotes" on public.quotes;
create policy "Anyone signed in can read quotes" on public.quotes for select to authenticated using (true);

-- A habit log may only point at one of your own habits.
create or replace function public.habit_belongs_to_user()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.habits h where h.id = new.habit_id and h.user_id = new.user_id) then
    raise exception 'habit % does not belong to this user', new.habit_id;
  end if;
  return new;
end;
$$;

drop trigger if exists habit_logs_owner on public.habit_logs;
create trigger habit_logs_owner
  before insert or update on public.habit_logs
  for each row execute function public.habit_belongs_to_user();

-- A packing-list line can only be added to one of your own trips.
create or replace function public.trip_belongs_to_user()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.trips t where t.id = new.trip_id and t.user_id = new.user_id) then
    raise exception 'trip % does not belong to this user', new.trip_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trip_items_owner on public.trip_items;
create trigger trip_items_owner
  before insert or update on public.trip_items
  for each row execute function public.trip_belongs_to_user();

-- Signed-in people use these tables through the API; signed-out visitors (anon) get nothing.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
