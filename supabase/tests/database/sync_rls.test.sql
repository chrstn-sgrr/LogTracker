-- Intent: a signed-in user reads, adds and changes only rows whose user_id is
-- their Clerk id (the token's sub); nobody deletes; anon reaches nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

create schema tests;
grant usage on schema tests to public;
create function tests.as_user(sub text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims',
           json_build_object('sub', sub, 'role', 'authenticated')::text, true);
$$;
grant execute on function tests.as_user(text) to public;

-- Every table the sync uses has RLS on and an owner-scoped policy set.
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0::bigint, 'RLS is on for every public table');
select is(
  (select count(*) from pg_policies where schemaname = 'public' and cmd = 'DELETE'),
  0::bigint, 'no table has a delete policy');
select is(
  (select count(*) from pg_policies where schemaname = 'public' and 'anon' = any(roles)),
  0::bigint, 'no policy names anon');
select is(
  (select count(*) from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'PUBLIC')),
  0::bigint, 'anon holds no grant on any public table');

-- A adds a workout without naming an owner: the token's sub owns it.
select tests.as_user('user_a');
select lives_ok($$
  insert into public.sessions (id, started_at, ended_at, exercises, updated_at)
  values ('11111111-1111-4111-8111-111111111111', '2026-12-20 07:00+08', '2026-12-20 08:10+08',
          '[{"id":"x","exerciseId":"guide:bench-press","sets":[{"weight":60,"reps":8}]}]',
          '2026-12-20 08:10+08')$$, 'A adds a workout');
select is((select user_id from public.sessions), 'user_a', 'the owner comes from the token');
select is((select count(*) from public.sessions), 1::bigint, 'A reads own workout');

-- B sees nothing of A's and changes nothing.
select tests.as_user('user_b');
select is((select count(*) from public.sessions), 0::bigint, 'B reads none of A''s rows');
update public.sessions set day_name = 'hijack'
  where id = '11111111-1111-4111-8111-111111111111';
select tests.as_user('user_a');
select is((select day_name from public.sessions), null, 'B did not change A''s row');

select tests.as_user('user_b');
select throws_ok($$
  insert into public.sessions (user_id, id, started_at, updated_at)
  values ('user_a', '22222222-2222-4222-8222-222222222222', now(), now())$$,
  '42501', null, 'B cannot write a row owned by A');

-- The same id from B is B's own row; A's stays as it was.
select lives_ok($$
  insert into public.sessions (user_id, id, started_at, updated_at, day_name)
  values ('user_b', '11111111-1111-4111-8111-111111111111', now(), now(), 'B day')$$,
  'B stores the same id as its own row');
select is((select day_name from public.sessions), 'B day', 'B reads its own copy');
select tests.as_user('user_a');
select is((select day_name from public.sessions), null, 'A''s copy of the same id is untouched');

-- An older copy from another device does not replace the newer row.
select lives_ok($$
  insert into public.sessions (user_id, id, started_at, updated_at, day_name)
  values ('user_a', '11111111-1111-4111-8111-111111111111', '2026-12-20 07:00+08', '2026-12-19 00:00+08', 'older')
  on conflict (user_id, id) do update set day_name = excluded.day_name, updated_at = excluded.updated_at$$,
  'an older copy raises no error');
select is((select day_name from public.sessions), null, 'the older copy was skipped');

-- A newer copy replaces it, carries the delete mark and moves the server stamp.
reset role;
create table tests.before_stamp as
  select server_updated_at from public.sessions where user_id = 'user_a';
grant select on tests.before_stamp to public;
select tests.as_user('user_a');
select lives_ok($$
  insert into public.sessions (user_id, id, started_at, updated_at, day_name, deleted_at)
  values ('user_a', '11111111-1111-4111-8111-111111111111', '2026-12-20 07:00+08', '2026-12-21 09:00+08', 'Upper A', '2026-12-21 09:00+08')
  on conflict (user_id, id) do update set day_name = excluded.day_name, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at$$,
  'a newer copy is stored');
select is((select day_name from public.sessions), 'Upper A', 'the newer copy won');
select ok((select s.deleted_at is not null and s.server_updated_at > b.server_updated_at
           from public.sessions s, tests.before_stamp b), 'the delete mark is stored and the server stamp moved');

-- Ownership cannot be handed over.
select throws_ok($$update public.sessions set user_id = 'user_b'$$,
  '42501', null, 'A cannot hand a row to B');

-- A clock far ahead is refused.
select throws_ok($$
  insert into public.bodyweight_entries (id, day, weight, unit, updated_at)
  values ('33333333-3333-4333-8333-333333333333', '2026-12-24', 80.5, 'kg', now() + interval '2 days')$$,
  '22008', null, 'an updated_at far ahead of the server is refused');

-- No hard deletes.
select throws_ok($$delete from public.sessions$$, '42501', null, 'a signed-in user cannot delete');

-- No sign-in, no access.
reset role;
set local role anon;
select throws_ok($$select count(*) from public.sessions$$, '42501', null, 'anon cannot read');

reset role;
select * from finish();
rollback;
