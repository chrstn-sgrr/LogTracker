-- Draft of the sync migration: one table per synced record type, owned by the
-- Clerk user in the token's sub claim, readable and writable only by that user.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Every synced row: refuse a copy older than the stored one, refuse a clock far
-- ahead of the server, and stamp the server time the pull cursor reads.
create function private.guard_sync_row() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- keep the newer copy already stored
  end if;
  if new.updated_at > now() + interval '5 minutes' then
    raise exception 'updated_at is ahead of the server clock'
      using errcode = '22008';
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end
$$;
revoke all on function private.guard_sync_row() from public, anon, authenticated;

create table public.sessions (
  user_id text not null default (auth.jwt() ->> 'sub'),
  id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  template_id uuid,
  day_name text check (char_length(day_name) <= 200),
  readiness jsonb check (readiness is null or jsonb_typeof(readiness) = 'object'),
  exercises jsonb not null default '[]' check (jsonb_typeof(exercises) = 'array'),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.routine_folders (
  user_id text not null default (auth.jwt() ->> 'sub'),
  id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.routine_days (
  user_id text not null default (auth.jwt() ->> 'sub'),
  id uuid not null,
  folder_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  position integer not null check (position >= 0),
  exercises jsonb not null default '[]' check (jsonb_typeof(exercises) = 'array'),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.custom_exercises (
  user_id text not null default (auth.jwt() ->> 'sub'),
  id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  muscle_group text not null
    check (muscle_group in ('chest', 'back', 'legs', 'shoulders', 'arms', 'core')),
  is_machine boolean not null default false,
  exercise_type text not null default 'weight_reps'
    check (exercise_type in ('weight_reps', 'bodyweight_reps', 'assisted_bodyweight', 'duration', 'distance_duration')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.bodyweight_entries (
  user_id text not null default (auth.jwt() ->> 'sub'),
  id uuid not null,
  day date not null,
  weight numeric(6, 2) not null check (weight > 0),
  unit text not null check (unit in ('lb', 'kg')),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- One note per exercise; exercise ids are guide:<slug> or a custom exercise's uuid.
create table public.exercise_notes (
  user_id text not null default (auth.jwt() ->> 'sub'),
  exercise_id text not null check (char_length(exercise_id) between 1 and 200),
  body text not null check (char_length(body) <= 2000),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, exercise_id)
);

create table public.user_settings (
  user_id text not null default (auth.jwt() ->> 'sub') primary key,
  unit text not null check (unit in ('lb', 'kg')),
  warmup_scheme jsonb not null check (jsonb_typeof(warmup_scheme) = 'array'),
  updated_at timestamptz not null,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- Same access rules on every table: signed-in users reach only their own rows;
-- no delete (deletes are marks), nothing for anon.
do $$
declare
  t text;
begin
  foreach t in array array['sessions', 'routine_folders', 'routine_days',
    'custom_exercises', 'bodyweight_entries', 'exercise_notes', 'user_settings']
  loop
    execute format('create index %1$s_pull_idx on public.%1$I (user_id, server_updated_at)', t);
    execute format('create trigger guard_sync_row before insert or update on public.%I
      for each row execute function private.guard_sync_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy "Users read their own rows" on public.%I
      for select to authenticated using ((select auth.jwt() ->> ''sub'') = user_id)', t);
    execute format('create policy "Users add their own rows" on public.%I
      for insert to authenticated with check ((select auth.jwt() ->> ''sub'') = user_id)', t);
    execute format('create policy "Users change their own rows" on public.%I
      for update to authenticated
      using ((select auth.jwt() ->> ''sub'') = user_id)
      with check ((select auth.jwt() ->> ''sub'') = user_id)', t);
  end loop;
end
$$;
