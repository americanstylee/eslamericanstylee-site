-- ESL American Stylee booking platform: database, security rules and booking logic.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste this file > Run.
-- Safe to re-run: it creates what is missing and replaces the functions.
--
-- Security model in one paragraph: the website only ever holds the public anon key.
-- Row Level Security decides what each signed-in person can read. Anything that changes
-- money or bookings goes through the functions at the bottom, which check every rule
-- (availability, notice, double booking, who you are) inside the database itself.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------- settings
create table if not exists public.settings (
  id boolean primary key default true check (id),
  min_notice_hours int not null default 12,
  cancel_notice_hours int not null default 12,
  hold_minutes int not null default 15,
  booking_window_days int not null default 28,
  payout_time_zone text not null default 'Asia/Manila'
);
-- Group class numbers (PROPOSED, change here once Alex confirms)
alter table public.settings add column if not exists group_max int not null default 12;
alter table public.settings add column if not exists group_minutes int not null default 50;
alter table public.settings add column if not exists group_dropin_cents int not null default 600;
alter table public.settings add column if not exists group_course_class_cents int not null default 500;
alter table public.settings add column if not exists group_teacher_class_cents int not null default 800;
alter table public.settings add column if not exists group_teacher_student_cents int not null default 100;
-- House rules (see the two agreements). Change a number here and in assets/config.js.
alter table public.settings add column if not exists rebook_days int;                         -- empty = Monday to Sunday of the booked week; 7 = within 7 days of the lesson
alter table public.settings add column if not exists moves_per_lesson int not null default 1; -- how many times a student may move one lesson
alter table public.settings add column if not exists late_minutes int not null default 15;    -- later than this counts as missed
alter table public.settings add column if not exists fee_bps int not null default 1610;       -- Schedule Disruption Fee: 16.10% of the teacher's pay for the lesson. 0 switches it off
alter table public.settings add column if not exists sick_days int not null default 2;        -- per teacher, per calendar quarter
alter table public.settings add column if not exists sick_rebook_days int not null default 14;
alter table public.settings add column if not exists issue_hours int not null default 48;
alter table public.settings add column if not exists invite_days int not null default 7;
alter table public.settings add column if not exists agreement_version text not null default '2026-12-20';
insert into public.settings (id) values (true) on conflict do nothing;

-- ---------------------------------------------------------------- people
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'student' check (role in ('student','teacher','admin')),
  account_type text not null default 'self' check (account_type in ('self','parent')),
  time_zone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table if not exists public.learners (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 40),
  age_group text,
  level text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- teachers
create table if not exists public.teachers (
  id uuid primary key references public.profiles(id) on delete cascade,
  slug text unique not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  display_name text not null default '',
  headline text not null default '',
  country text not null default '',
  languages text[] not null default '{}',
  about text not null default '' check (char_length(about) <= 4000),
  specialties text[] not null default '{}',
  video_url text not null default '',
  photo_url text not null default '',
  time_zone text not null default 'Asia/Manila',
  tier text not null default 'team' check (tier in ('founder','team')),
  lesson_lengths int[] not null default '{25,50}',
  status text not null default 'draft' check (status in ('draft','pending','published','hidden')),
  color text not null default '#1F8A9E',
  updated_at timestamptz not null default now()
);

-- Private teacher details: only the teacher and the admin can read them.
create table if not exists public.teacher_private (
  teacher_id uuid primary key references public.teachers(id) on delete cascade,
  meet_link text not null default '',
  payout_details text not null default ''
);

create table if not exists public.availability_rules (
  id bigint generated always as identity primary key,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  dow int not null check (dow between 1 and 7),          -- 1 Monday ... 7 Sunday, in the teacher's time zone
  start_time time not null,
  end_time time not null,                                -- 24:00 allowed
  check (end_time > start_time)
);
create index if not exists availability_rules_teacher on public.availability_rules(teacher_id);

create table if not exists public.time_off (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text not null default '',
  check (ends_at > starts_at)
);

-- ---------------------------------------------------------------- money
create table if not exists public.products (
  code text primary key,
  tier text not null check (tier in ('founder','team')),
  kind text not null check (kind in ('demo','lesson','package','group','makeup')),
  minutes int not null,
  lessons int not null default 1,
  price_cents int not null,
  teacher_pay_cents int not null default 0,              -- per lesson taught
  active boolean not null default true
);
insert into public.products (code, tier, kind, minutes, lessons, price_cents, teacher_pay_cents) values
  ('founder_demo',   'founder','demo',    60, 1,   500,   0),
  ('founder_single', 'founder','lesson',  50, 1,  3800,   0),
  ('founder_pack6',  'founder','package', 50, 6, 18000,   0),
  ('founder_pack12', 'founder','package', 50, 12,30000,   0),
  ('team_demo',      'team',   'demo',    60, 1,   500, 250),
  ('team_25',        'team',   'lesson',  25, 1,   800, 400),
  ('team_50',        'team',   'lesson',  50, 1,  1600, 800),
  ('group',          'team',   'group',   50, 1,     0,   0),
  ('founder_free25', 'founder','makeup',  25, 1,     0,   0),   -- free lesson owed after a teacher misses one
  ('team_free25',    'team',   'makeup',  25, 1,     0,   0)
on conflict (code) do update set tier=excluded.tier, kind=excluded.kind, minutes=excluded.minutes, lessons=excluded.lessons,
  price_cents=excluded.price_cents, teacher_pay_cents=excluded.teacher_pay_cents;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id),
  product_code text not null references public.products(code),
  teacher_id uuid not null references public.teachers(id),
  booking_id uuid,
  amount_cents int not null,
  currency text not null default 'USD',
  status text not null default 'created' check (status in ('created','paid','refunded','failed')),
  paypal_order_id text unique,
  paypal_capture_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists public.credits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id),
  product_code text not null references public.products(code),
  minutes int not null,
  total int not null,
  remaining int not null check (remaining >= 0),
  order_id uuid references public.orders(id),
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id),
  student_id uuid not null references public.profiles(id),
  learner_id uuid references public.learners(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  minutes int not null,
  kind text not null check (kind in ('demo','lesson')),
  product_code text not null references public.products(code),
  status text not null check (status in ('held','confirmed','completed','no_show','cancelled','expired',
    'rebook',          -- canceled in time, waiting for a new time before rebook_by
    'moved',           -- replaced by a new booking
    'charged',         -- the student canceled late or never rebooked: the lesson is used, the teacher is paid
    'teacher_missed')),
  hold_until timestamptz,
  price_cents int not null default 0,
  teacher_pay_cents int not null default 0,
  paid_by text check (paid_by in ('order','credit')),
  credit_id uuid references public.credits(id),
  order_id uuid references public.orders(id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check (ends_at > starts_at)
);
alter table public.bookings add column if not exists record_ok boolean not null default false;  -- student or parent agreed to recording for the feedback report
alter table public.bookings add column if not exists cancelled_by text check (cancelled_by in ('student','teacher','school'));
alter table public.bookings add column if not exists rebook_by timestamptz;
alter table public.bookings add column if not exists excused boolean not null default false;   -- sick day or emergency: no fee
alter table public.bookings add column if not exists moved_from uuid references public.bookings(id);
alter table public.bookings add column if not exists moves int not null default 0;
alter table public.bookings add column if not exists teacher_joined_at timestamptz;
alter table public.bookings add column if not exists student_joined_at timestamptz;
create index if not exists bookings_teacher_time on public.bookings(teacher_id, starts_at);
create index if not exists bookings_student on public.bookings(student_id, starts_at);
-- The database itself refuses two live lessons for one teacher at the same time.
do $$ begin
  alter table public.bookings add constraint bookings_no_overlap
    exclude using gist (teacher_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('held','confirmed','completed','no_show'));
exception when duplicate_object or duplicate_table then null; end $$;

-- Lesson reports: grammar corrections, pronunciation notes and speaking time after one-to-one lessons.
create table if not exists public.lesson_reports (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  grammar text not null default '',
  pronunciation text not null default '',
  speaking_pct int check (speaking_pct between 0 and 100),
  next_focus text not null default '',
  written_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

-- Group classes: a drop-in class has one session, a course has one session a week.
create table if not exists public.group_classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id),
  kind text not null check (kind in ('dropin','course')),
  title text not null check (char_length(title) between 4 and 80),
  about text not null default '',
  audience text not null default '',
  level text not null default '',
  minutes int not null,
  capacity int not null,
  price_cents int not null,              -- per student for the whole class or course
  status text not null default 'pending' check (status in ('pending','published','cancelled')),
  created_at timestamptz not null default now()
);
create table if not exists public.group_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.group_classes(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null
);
alter table public.group_sessions add column if not exists status text not null default 'planned' check (status in ('planned','missed','sick'));  -- missed and sick sessions are not paid
create index if not exists group_sessions_class on public.group_sessions(class_id, starts_at);
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.group_classes(id),
  student_id uuid not null references public.profiles(id),
  learner_id uuid references public.learners(id) on delete set null,
  status text not null check (status in ('held','confirmed','cancelled','expired','refund_due','refunded','moved','charged')),
  hold_until timestamptz,
  price_cents int not null,
  order_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists enrollments_class on public.enrollments(class_id);
alter table public.orders add column if not exists enrollment_id uuid references public.enrollments(id);

create table if not exists public.payouts (
  teacher_id uuid not null references public.teachers(id),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  amount_cents int not null,
  paid_at timestamptz not null default now(),
  note text not null default '',
  primary key (teacher_id, month)
);

-- The Schedule Disruption Fee. One row per lesson at most; Alex can waive it.
create table if not exists public.teacher_charges (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id),
  booking_id uuid unique not null references public.bookings(id),
  cents int not null check (cents > 0),
  created_at timestamptz not null default now(),
  waived_at timestamptz
);
create table if not exists public.sick_days (
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (teacher_id, day)
);
-- "My teacher did not come" and "I disagree". Alex decides each one.
create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  opened_by uuid not null references public.profiles(id),
  side text not null check (side in ('student','teacher')),
  kind text not null check (kind in ('teacher_missed','dispute')),
  note text not null default '',
  status text not null default 'open' check (status in ('open','upheld','declined')),
  reply text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists issues_one_open on public.issues(booking_id, side) where (status = 'open');
-- Signed agreements: typed name, version and time.
create table if not exists public.agreements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('student','teacher')),
  version text not null,
  signed_name text not null check (char_length(signed_name) between 3 and 120),
  signed_at timestamptz not null default now(),
  primary key (user_id, kind, version)
);
-- Edits to a live profile wait here until Alex approves them. Never public.
create table if not exists public.teacher_changes (
  teacher_id uuid primary key references public.teachers(id) on delete cascade,
  changes jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.invites (
  code text primary key,
  email text not null default '',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  used_by uuid references public.profiles(id),
  used_at timestamptz,
  expires_at timestamptz not null default now() + interval '7 days'
);

-- ---------------------------------------------------------------- helpers
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.has_agreed(p_user uuid, p_kind text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from agreements a, settings c where a.user_id = p_user and a.kind = p_kind and a.version = c.agreement_version);
$$;
create or replace function public.sign_agreement(p_kind text, p_name text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.' using errcode = 'P0001'; end if;
  if p_kind not in ('student','teacher') or char_length(trim(coalesce(p_name, ''))) < 3 then raise exception 'Type your full name to sign.' using errcode = 'P0001'; end if;
  insert into agreements (user_id, kind, version, signed_name) select auth.uid(), p_kind, agreement_version, left(trim(p_name), 120) from settings
    on conflict do nothing;
end $$;

-- New sign ups get a profile automatically.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, account_type, time_zone)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          case when new.raw_user_meta_data->>'account_type' = 'parent' then 'parent' else 'self' end,
          coalesce(nullif(new.raw_user_meta_data->>'time_zone', ''), 'UTC'))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Students may not promote themselves: role changes only through invites or the admin.
create or replace function public.protect_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is empty in the SQL editor and for the server, so Alex can still change roles there.
  if auth.uid() is not null and not is_admin() then
    if new.role is distinct from old.role and coalesce(current_setting('app.allow_role_change', true), '') <> 'on' then
      new.role := old.role;
    end if;
    new.email := old.email;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles for each row execute function public.protect_profile();

-- Teachers may edit their profile but not their status, tier or slug.
create or replace function public.protect_teacher() returns trigger language plpgsql security definer set search_path = public as $$
declare ch jsonb := '{}'; k text; o jsonb := to_jsonb(old); n jsonb := to_jsonb(new);
begin
  if auth.uid() is not null and not is_admin() then
    new.tier := old.tier; new.slug := old.slug;
    if new.status is distinct from old.status and not (old.status in ('draft','hidden') and new.status in ('draft','pending')) then
      new.status := old.status;
    end if;
    if new.status = 'pending' and old.status <> 'pending' and not has_agreed(old.id, 'teacher') then
      raise exception 'Sign the teacher agreement first.' using errcode = 'P0001';
    end if;
    -- A live profile never changes in public until Alex approves: park the new text, photo or video.
    if old.status = 'published' then
      foreach k in array array['display_name','headline','country','languages','about','specialties','video_url','photo_url'] loop
        if n->k is distinct from o->k then ch := ch || jsonb_build_object(k, n->k); end if;
      end loop;
      if ch <> '{}' then
        insert into teacher_changes (teacher_id, changes) values (old.id, ch)
          on conflict (teacher_id) do update set changes = excluded.changes, created_at = now();
      end if;
      new.display_name := old.display_name; new.headline := old.headline; new.country := old.country; new.languages := old.languages;
      new.about := old.about; new.specialties := old.specialties; new.video_url := old.video_url; new.photo_url := old.photo_url;
    end if;
  end if;
  if new.tier = 'founder' then new.lesson_lengths := '{50}'; end if;
  new.lesson_lengths := array(select x from unnest(new.lesson_lengths) x where x in (25, 50));
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists teachers_protect on public.teachers;
create trigger teachers_protect before update on public.teachers for each row execute function public.protect_teacher();

-- Is [p_start, p_end) inside the teacher's weekly availability? Checked every 5 minutes, so it
-- works across midnight and daylight saving changes.
create or replace function public.within_availability(p_teacher uuid, p_start timestamptz, p_end timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1
    from generate_series(p_start, p_end - interval '1 minute', interval '5 minutes') s,
         teachers t
    where t.id = p_teacher
      and not exists (
        select 1 from availability_rules r
        where r.teacher_id = p_teacher
          and r.dow = extract(isodow from (s at time zone t.time_zone))::int
          and (s at time zone t.time_zone)::time >= r.start_time
          and r.end_time - (s at time zone t.time_zone)::time >= interval '5 minutes'
      )
  );
$$;

-- Busy times for the public calendar: no names, no notes.
create or replace function public.get_busy(p_teacher uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz) language sql stable security definer set search_path = public as $$
  select b.starts_at, b.ends_at from bookings b
   where b.teacher_id = p_teacher and b.starts_at < p_to and b.ends_at > p_from
     and (b.status in ('confirmed','completed','no_show') or (b.status = 'held' and b.hold_until > now()))
  union all
  select o.starts_at, o.ends_at from time_off o
   where o.teacher_id = p_teacher and o.starts_at < p_to and o.ends_at > p_from
  union all
  select gs.starts_at, gs.ends_at from group_sessions gs join group_classes gc on gc.id = gs.class_id
   where gc.teacher_id = p_teacher and gc.status in ('pending','published') and gs.starts_at < p_to and gs.ends_at > p_from;
$$;

create or replace function public.demo_used(p_student uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from bookings where student_id = p_student and kind = 'demo' and status in ('held','confirmed','completed','no_show','rebook','charged') and (status <> 'held' or hold_until > now()));
$$;

-- ---------------------------------------------------------------- booking
-- Every rule about a start time, in one place: used for new bookings and for moved ones.
create or replace function public.check_slot(p_teacher uuid, p_start timestamptz, p_end timestamptz) returns void
language plpgsql stable security definer set search_path = public as $$
declare cfg settings%rowtype;
begin
  select * into cfg from settings limit 1;
  if extract(epoch from p_start)::bigint % 300 <> 0 then raise exception 'Pick one of the listed start times.' using errcode = 'P0001'; end if;
  if p_start < now() + make_interval(hours => cfg.min_notice_hours) then
    raise exception 'Lessons must be booked at least % hours ahead.', cfg.min_notice_hours using errcode = 'P0001'; end if;
  if p_start > now() + make_interval(days => cfg.booking_window_days) then
    raise exception 'That date is too far ahead to book yet.' using errcode = 'P0001'; end if;
  if not within_availability(p_teacher, p_start, p_end) then
    raise exception 'That time is outside the teacher''s open hours.' using errcode = 'P0001'; end if;
  if exists (select 1 from time_off o where o.teacher_id = p_teacher and o.starts_at < p_end and o.ends_at > p_start) then
    raise exception 'The teacher is away at that time.' using errcode = 'P0001'; end if;
  if exists (select 1 from group_sessions gs join group_classes gc on gc.id = gs.class_id
             where gc.teacher_id = p_teacher and gc.status in ('pending','published') and gs.starts_at < p_end and gs.ends_at > p_start) then
    raise exception 'The teacher has a group class at that time.' using errcode = 'P0001'; end if;
end $$;

drop function if exists public.book_lesson(uuid, timestamptz, text, uuid);
create or replace function public.book_lesson(p_teacher uuid, p_start timestamptz, p_product text, p_learner uuid default null, p_record_ok boolean default false)
returns public.bookings language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  cfg settings%rowtype;
  t teachers%rowtype;
  p products%rowtype;
  c credits%rowtype;
  per_lesson int;
  b bookings%rowtype;
  p_end timestamptz;
begin
  if me is null then raise exception 'Please log in first.' using errcode = 'P0001'; end if;
  if not has_agreed(me, 'student') then raise exception 'Sign the student agreement first.' using errcode = 'P0001'; end if;
  select * into cfg from settings limit 1;
  select * into t from teachers where id = p_teacher and status = 'published';
  if not found then raise exception 'That teacher is not available.' using errcode = 'P0001'; end if;
  if t.id = me then raise exception 'You cannot book yourself.' using errcode = 'P0001'; end if;
  select * into p from products where code = p_product and active;
  if not found or p.tier <> t.tier or p.kind in ('package','group') then raise exception 'That lesson type is not offered by this teacher.' using errcode = 'P0001'; end if;
  if p.kind = 'lesson' and not (p.minutes = any (t.lesson_lengths)) then raise exception 'That lesson length is not offered by this teacher.' using errcode = 'P0001'; end if;
  if p_learner is not null and not exists (select 1 from learners where id = p_learner and owner_id = me) then
    raise exception 'Choose one of your learners.' using errcode = 'P0001'; end if;
  p_end := p_start + make_interval(mins => p.minutes);
  perform check_slot(t.id, p_start, p_end);

  -- release expired holds for this teacher so they do not block the slot
  update bookings set status = 'expired' where teacher_id = t.id and status = 'held' and hold_until <= now();

  -- A credit pays for the lesson: package lessons, returned lessons, a returned demo, or a free lesson owed.
  select cr.* into c from credits cr join products cp on cp.code = cr.product_code
    where cr.owner_id = me and cr.teacher_id = t.id and cr.minutes = p.minutes and cr.remaining > 0
      and case when p.kind = 'lesson' then cp.kind in ('lesson','package') else cp.kind = p.kind end
    order by cr.created_at limit 1 for update of cr;
  if p.kind = 'makeup' and c.id is null then raise exception 'You do not have a free lesson with this teacher.' using errcode = 'P0001'; end if;
  if p.kind = 'demo' and c.id is null and demo_used(me) then raise exception 'The demo lesson is one per student.' using errcode = 'P0001'; end if;

  begin
    if c.id is not null then
      select (pp.price_cents / pp.lessons) into per_lesson from products pp where pp.code = c.product_code;
      update credits set remaining = remaining - 1 where id = c.id;
      insert into bookings (teacher_id, student_id, learner_id, starts_at, ends_at, minutes, kind, product_code, status, price_cents, teacher_pay_cents, paid_by, credit_id, record_ok)
        values (t.id, me, p_learner, p_start, p_end, p.minutes, case when p.kind = 'demo' then 'demo' else 'lesson' end, p.code, 'confirmed', per_lesson, p.teacher_pay_cents, 'credit', c.id, coalesce(p_record_ok, false))
        returning * into b;
    else
      insert into bookings (teacher_id, student_id, learner_id, starts_at, ends_at, minutes, kind, product_code, status, hold_until, price_cents, teacher_pay_cents, record_ok)
        values (t.id, me, p_learner, p_start, p_end, p.minutes, case when p.kind = 'demo' then 'demo' else 'lesson' end, p.code, 'held',
                now() + make_interval(mins => cfg.hold_minutes), p.price_cents, p.teacher_pay_cents, coalesce(p_record_ok, false))
        returning * into b;
    end if;
  exception when exclusion_violation then
    raise exception 'That time was just taken. Please pick another.' using errcode = 'P0001';
  end;
  return b;
end $$;

-- ---------------------------------------------------------------- canceling, rebooking, fees
-- Internal helpers: no one can call these three from the website.
create or replace function public.return_credit(b public.bookings) returns void language plpgsql security definer set search_path = public as $$
begin
  if b.credit_id is not null then update credits set remaining = remaining + 1 where id = b.credit_id;
  else insert into credits (owner_id, teacher_id, product_code, minutes, total, remaining, order_id)
         values (b.student_id, b.teacher_id, b.product_code, b.minutes, 1, 1, b.order_id); end if;
end $$;
create or replace function public.add_fee(b public.bookings) returns void language plpgsql security definer set search_path = public as $$
declare c int;
begin
  if b.excused then return; end if;
  select round(b.teacher_pay_cents * fee_bps / 10000.0) into c from settings;
  if c > 0 then insert into teacher_charges (teacher_id, booking_id, cents) values (b.teacher_id, b.id, c) on conflict (booking_id) do nothing; end if;
end $$;
-- Is there any open start time for this kind of lesson, with any teacher of the same tier, before p_to?
create or replace function public.any_open(p_tier text, p_minutes int, p_kind text, p_to timestamptz) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from teachers t, settings cfg,
      generate_series(to_timestamp(ceil(extract(epoch from now() + make_interval(hours => cfg.min_notice_hours)) / 1800) * 1800), p_to - interval '1 second', interval '30 minutes') g
    where t.status = 'published' and t.tier = p_tier and (p_kind = 'demo' or p_tier = 'founder' or p_minutes = any (t.lesson_lengths))
      and within_availability(t.id, g, g + make_interval(mins => p_minutes))
      and not exists (select 1 from get_busy(t.id, g, g + make_interval(mins => p_minutes))));
$$;

-- The last moment a canceled lesson can move to. If no teacher has an open time that week, the student gets the following week too.
create or replace function public.rebook_deadline(p_booking uuid) returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare b bookings%rowtype; cfg settings%rowtype; z text; d timestamptz; tr text;
begin
  select * into b from bookings where id = p_booking and (student_id = auth.uid() or teacher_id = auth.uid() or is_admin());
  if not found then raise exception 'Not your lesson.' using errcode = 'P0001'; end if;
  if b.rebook_by is not null then return b.rebook_by; end if;
  select * into cfg from settings limit 1;
  select time_zone into z from profiles where id = b.student_id;
  select tier into tr from teachers where id = b.teacher_id;
  d := case when cfg.rebook_days is null then (date_trunc('week', b.starts_at at time zone z) + interval '7 days') at time zone z
            else b.starts_at + make_interval(days => cfg.rebook_days) end;
  if not any_open(tr, b.minutes, b.kind, d) then d := d + interval '7 days'; end if;
  return d;
end $$;

drop function if exists public.cancel_booking(uuid);
create or replace function public.cancel_booking(p_booking uuid) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  cfg settings%rowtype;
  b bookings%rowtype;
  late boolean;
begin
  select * into cfg from settings limit 1;
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'Lesson not found.' using errcode = 'P0001'; end if;
  if not (b.student_id = me or b.teacher_id = me or is_admin()) then raise exception 'Not your lesson.' using errcode = 'P0001'; end if;
  if b.status = 'held' then update bookings set status = 'cancelled', cancelled_at = now() where id = b.id returning * into b; return b; end if;
  if b.status <> 'confirmed' then raise exception 'This lesson cannot be canceled.' using errcode = 'P0001'; end if;
  if b.starts_at <= now() then raise exception 'This lesson has already started.' using errcode = 'P0001'; end if;
  late := b.starts_at - now() < make_interval(hours => cfg.cancel_notice_hours);
  if b.student_id = me then
    update bookings set cancelled_by = 'student', cancelled_at = now(),
        status = case when late or b.moves >= cfg.moves_per_lesson then 'charged' else 'rebook' end,
        rebook_by = case when late or b.moves >= cfg.moves_per_lesson then null else rebook_deadline(b.id) end
      where id = b.id returning * into b;
  elsif b.teacher_id = me then
    update bookings set cancelled_by = 'teacher', cancelled_at = now(), status = 'rebook', rebook_by = rebook_deadline(b.id) where id = b.id returning * into b;
    if late then perform add_fee(b); end if;
  else
    update bookings set cancelled_by = 'school', cancelled_at = now(), status = 'rebook', excused = true, rebook_by = b.starts_at + make_interval(days => cfg.sick_rebook_days)
      where id = b.id returning * into b;
  end if;
  return b;
end $$;

-- Move a lesson to a new time: directly, or after it was canceled.
create or replace function public.move_booking(p_booking uuid, p_start timestamptz, p_teacher uuid default null) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare cfg settings%rowtype; b bookings%rowtype; n bookings%rowtype; t teachers%rowtype; old_tier text; lim timestamptz;
begin
  select * into cfg from settings limit 1;
  select * into b from bookings where id = p_booking and student_id = auth.uid() for update;
  if not found then raise exception 'Not your lesson.' using errcode = 'P0001'; end if;
  if b.status = 'confirmed' then
    if b.starts_at - now() < make_interval(hours => cfg.cancel_notice_hours) then raise exception 'Lessons can be moved up to % hours before they start.', cfg.cancel_notice_hours using errcode = 'P0001'; end if;
    if b.moves >= cfg.moves_per_lesson then raise exception 'This lesson has already been moved once.' using errcode = 'P0001'; end if;
  elsif b.status <> 'rebook' or b.rebook_by <= now() then raise exception 'This lesson can no longer be moved.' using errcode = 'P0001'; end if;
  lim := rebook_deadline(b.id);
  if p_start >= lim then raise exception 'Choose a time before the deadline for this lesson.' using errcode = 'P0001'; end if;
  select tier into old_tier from teachers where id = b.teacher_id;
  select * into t from teachers where id = coalesce(p_teacher, b.teacher_id) and status = 'published';
  if not found or t.tier <> old_tier or t.id = b.student_id or not (b.kind = 'demo' or t.tier = 'founder' or b.minutes = any (t.lesson_lengths)) then
    raise exception 'That teacher does not offer this lesson.' using errcode = 'P0001'; end if;
  perform check_slot(t.id, p_start, p_start + make_interval(mins => b.minutes));
  update bookings set status = 'expired' where teacher_id = t.id and status = 'held' and hold_until <= now();
  update bookings set status = 'moved' where id = b.id;
  begin
    insert into bookings (teacher_id, student_id, learner_id, starts_at, ends_at, minutes, kind, product_code, status, price_cents, teacher_pay_cents, paid_by, credit_id, order_id, record_ok, moved_from, moves)
      values (t.id, b.student_id, b.learner_id, p_start, p_start + make_interval(mins => b.minutes), b.minutes, b.kind, b.product_code, 'confirmed', b.price_cents, b.teacher_pay_cents,
              b.paid_by, b.credit_id, b.order_id, b.record_ok, b.id, b.moves + case when b.cancelled_by in ('teacher','school') then 0 else 1 end)
      returning * into n;
  exception when exclusion_violation then raise exception 'That time was just taken. Please pick another.' using errcode = 'P0001';
  end;
  return n;
end $$;

-- The teacher canceled and no new time suits the student: the lesson goes back to the student's account.
create or replace function public.take_lesson_back(p_booking uuid) returns public.bookings language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype;
begin
  select * into b from bookings where id = p_booking and (student_id = auth.uid() or is_admin()) for update;
  if not found or b.status <> 'rebook' or b.cancelled_by = 'student' then raise exception 'This lesson cannot be returned.' using errcode = 'P0001'; end if;
  perform return_credit(b); perform add_fee(b);
  update bookings set status = 'cancelled' where id = b.id returning * into b;
  return b;
end $$;

-- Closes every canceled lesson whose deadline passed. Runs when anyone opens their lessons, and every hour if pg_cron is on.
create or replace function public.settle_due() returns int language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype; n int := 0;
begin
  for b in select * from bookings where status = 'rebook' and rebook_by <= now() for update skip locked loop
    if b.cancelled_by = 'student' then update bookings set status = 'charged' where id = b.id;
    else perform return_credit(b); perform add_fee(b); update bookings set status = 'cancelled' where id = b.id; end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- A sick day covers every lesson that day: no fee, no free lesson owed, students get two weeks to rebook.
create or replace function public.sick_days_left(p_day date default null) returns int language sql stable security definer set search_path = public as $$
  select greatest(0, c.sick_days - (select count(*) from sick_days s where s.teacher_id = auth.uid()
    and date_trunc('quarter', s.day) = date_trunc('quarter', coalesce(p_day, (now() at time zone c.payout_time_zone)::date)))::int) from settings c;
$$;
create or replace function public.take_sick_day(p_day date) returns int language plpgsql security definer set search_path = public as $$
declare t teachers%rowtype; cfg settings%rowtype; b bookings%rowtype; n int := 0; today date;
begin
  select * into cfg from settings limit 1;
  select * into t from teachers where id = auth.uid() for update;
  if not found then raise exception 'This is for teachers.' using errcode = 'P0001'; end if;
  today := (now() at time zone t.time_zone)::date;
  if p_day < today or p_day > today + 1 then raise exception 'A sick day is for today or tomorrow.' using errcode = 'P0001'; end if;
  if exists (select 1 from sick_days where teacher_id = t.id and day = p_day) then raise exception 'That day is already a sick day.' using errcode = 'P0001'; end if;
  if sick_days_left(p_day) < 1 then raise exception 'You have used your sick days for these three months. Message the school.' using errcode = 'P0001'; end if;
  insert into sick_days (teacher_id, day) values (t.id, p_day);
  for b in select * from bookings where teacher_id = t.id and status = 'confirmed' and starts_at > now() and (starts_at at time zone t.time_zone)::date = p_day for update loop
    update bookings set status = 'rebook', cancelled_by = 'teacher', cancelled_at = now(), excused = true, rebook_by = b.starts_at + make_interval(days => cfg.sick_rebook_days) where id = b.id;
    n := n + 1;
  end loop;
  update group_sessions gs set status = 'sick' from group_classes gc where gc.id = gs.class_id and gc.teacher_id = t.id and gc.status = 'published'
    and gs.starts_at > now() and (gs.starts_at at time zone t.time_zone)::date = p_day;
  insert into time_off (teacher_id, starts_at, ends_at, note) values (t.id, p_day::timestamp at time zone t.time_zone, (p_day + 1)::timestamp at time zone t.time_zone, 'Sick day');
  return n;
end $$;

-- Both sides enter through this, so the school can see who came and when.
create or replace function public.join_lesson(p_booking uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update bookings set teacher_joined_at = case when teacher_id = auth.uid() then coalesce(teacher_joined_at, now()) else teacher_joined_at end,
                      student_joined_at = case when student_id = auth.uid() then coalesce(student_joined_at, now()) else student_joined_at end
   where id = p_booking and status = 'confirmed' and (teacher_id = auth.uid() or student_id = auth.uid())
     and now() between starts_at - interval '15 minutes' and ends_at;
end $$;

create or replace function public.mark_lesson(p_booking uuid, p_status text) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype; w int;
begin
  if p_status not in ('completed','no_show') then raise exception 'Unknown status.' using errcode = 'P0001'; end if;
  select * into b from bookings where id = p_booking for update;
  if not found or not (b.teacher_id = auth.uid() or is_admin()) then raise exception 'Not your lesson.' using errcode = 'P0001'; end if;
  if b.status not in ('confirmed','completed','no_show') then raise exception 'Only confirmed lessons can be marked.' using errcode = 'P0001'; end if;
  if b.starts_at > now() then raise exception 'You can mark a lesson after it starts.' using errcode = 'P0001'; end if;
  select late_minutes into w from settings;
  if p_status = 'no_show' and now() < b.starts_at + make_interval(mins => w) then raise exception 'Wait % minutes before marking a student absent.', w using errcode = 'P0001'; end if;
  update bookings set status = p_status where id = b.id returning * into b;
  return b;
end $$;

create or replace function public.report_issue(p_booking uuid, p_kind text, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype; cfg settings%rowtype; sd text;
begin
  select * into cfg from settings limit 1;
  select * into b from bookings where id = p_booking and (student_id = auth.uid() or teacher_id = auth.uid());
  if not found then raise exception 'Not your lesson.' using errcode = 'P0001'; end if;
  sd := case when b.student_id = auth.uid() then 'student' else 'teacher' end;
  if p_kind not in ('teacher_missed','dispute') or (p_kind = 'teacher_missed' and sd <> 'student') then raise exception 'Unknown report.' using errcode = 'P0001'; end if;
  if p_kind = 'teacher_missed' and (b.status not in ('confirmed','completed','no_show') or now() < b.starts_at + make_interval(mins => cfg.late_minutes)) then
    raise exception 'Wait % minutes after the start time, then report it.', cfg.late_minutes using errcode = 'P0001'; end if;
  if p_kind = 'dispute' and b.status not in ('completed','no_show','charged','cancelled','rebook','teacher_missed','moved') then raise exception 'There is nothing to review on this lesson yet.' using errcode = 'P0001'; end if;
  if now() > greatest(b.ends_at, coalesce(b.rebook_by, b.ends_at)) + make_interval(hours => cfg.issue_hours) then raise exception 'Reports close % hours after the lesson.', cfg.issue_hours using errcode = 'P0001'; end if;
  if exists (select 1 from issues where booking_id = b.id and side = sd) then raise exception 'You already sent a report about this lesson.' using errcode = 'P0001'; end if;
  insert into issues (booking_id, opened_by, side, kind, note) values (b.id, auth.uid(), sd, p_kind, left(coalesce(p_note, ''), 1000));
end $$;

-- Alex decides. Student upheld: the lesson comes back (plus a free 25-minute lesson if the teacher missed it). Teacher upheld: the fee is waived.
create or replace function public.decide_issue(p_issue uuid, p_uphold boolean, p_reply text) returns void language plpgsql security definer set search_path = public as $$
declare i issues%rowtype; b bookings%rowtype; tr text;
begin
  if not is_admin() then raise exception 'Only the school admin can do that.' using errcode = 'P0001'; end if;
  select * into i from issues where id = p_issue and status = 'open' for update;
  if not found then raise exception 'That report is already closed.' using errcode = 'P0001'; end if;
  select * into b from bookings where id = i.booking_id for update;
  if p_uphold and i.side = 'student' then
    if b.status in ('confirmed','completed','no_show','charged') then perform return_credit(b); end if;
    update bookings set status = case when i.kind = 'teacher_missed' then 'teacher_missed' when status in ('confirmed','completed','no_show','charged') then 'cancelled' else status end where id = b.id;
    if i.kind = 'teacher_missed' then
      select tier into tr from teachers where id = b.teacher_id;
      insert into credits (owner_id, teacher_id, product_code, minutes, total, remaining) values (b.student_id, b.teacher_id, tr || '_free25', 25, 1, 1);
    end if;
  elsif p_uphold then
    update teacher_charges set waived_at = now() where booking_id = b.id;
    update bookings set excused = true where id = b.id;
  end if;
  update issues set status = case when p_uphold then 'upheld' else 'declined' end, reply = left(coalesce(p_reply, ''), 1000), decided_at = now() where id = i.id;
end $$;

-- Profile changes on a live teacher page.
create or replace function public.decide_changes(p_teacher uuid, p_approve boolean, p_video text default null) returns void language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  if not is_admin() then raise exception 'Only the school admin can do that.' using errcode = 'P0001'; end if;
  select changes into c from teacher_changes where teacher_id = p_teacher for update;
  if c is null then raise exception 'Nothing is waiting for this teacher.' using errcode = 'P0001'; end if;
  if p_approve then
    update teachers t set display_name = coalesce(c->>'display_name', t.display_name), headline = coalesce(c->>'headline', t.headline), country = coalesce(c->>'country', t.country),
      about = coalesce(c->>'about', t.about), photo_url = coalesce(c->>'photo_url', t.photo_url), video_url = coalesce(nullif(p_video, ''), c->>'video_url', t.video_url),
      languages = case when c ? 'languages' then array(select jsonb_array_elements_text(c->'languages')) else t.languages end,
      specialties = case when c ? 'specialties' then array(select jsonb_array_elements_text(c->'specialties')) else t.specialties end
    where id = p_teacher;
  end if;
  delete from teacher_changes where teacher_id = p_teacher;
end $$;

-- Lessons for the signed-in person, as student/parent or as teacher, with names and the Meet link.
drop function if exists public.my_lessons();
create or replace function public.my_lessons() returns table (
  id uuid, teacher_id uuid, student_id uuid, learner_id uuid, starts_at timestamptz, ends_at timestamptz, minutes int, kind text,
  product_code text, status text, hold_until timestamptz, price_cents int, teacher_pay_cents int, paid_by text,
  teacher_name text, teacher_slug text, teacher_zone text, student_name text, learner_name text, learner_info text, my_role text, meet_link text,
  record_ok boolean, has_report boolean, cancelled_by text, rebook_by timestamptz, excused boolean, moves int, fee_cents int, issue_status text, issue_reply text)
language sql volatile security definer set search_path = public as $$
  select settle_due();
  select b.id, b.teacher_id, b.student_id, b.learner_id, b.starts_at, b.ends_at, b.minutes, b.kind, b.product_code, b.status, b.hold_until,
         b.price_cents, b.teacher_pay_cents, b.paid_by,
         t.display_name, t.slug, t.time_zone, s.full_name, l.first_name, nullif(concat_ws(', ', l.age_group, l.level), ''),
         case when b.teacher_id = auth.uid() then 'teacher' else 'student' end,
         case when b.status = 'confirmed' then tp.meet_link end,
         b.record_ok, exists (select 1 from lesson_reports r where r.booking_id = b.id),
         b.cancelled_by, b.rebook_by, b.excused, b.moves,
         case when b.teacher_id = auth.uid() then (select f.cents from teacher_charges f where f.booking_id = b.id and f.waived_at is null) end,
         i.status, i.reply
  from bookings b
  join teachers t on t.id = b.teacher_id
  join profiles s on s.id = b.student_id
  left join learners l on l.id = b.learner_id
  left join teacher_private tp on tp.teacher_id = b.teacher_id
  left join issues i on i.booking_id = b.id and i.opened_by = auth.uid()
  where (b.student_id = auth.uid() or b.teacher_id = auth.uid())
    and b.status not in ('expired','moved') and not (b.status = 'held' and b.hold_until <= now())
  order by b.starts_at;
$$;

-- Called only by the PayPal edge function (service role) after PayPal confirms the money arrived.
create or replace function public.confirm_paid_order(p_order uuid, p_capture text) returns text
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  p products%rowtype;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.status = 'paid' then return 'already'; end if;
  update orders set status = 'paid', paid_at = now(), paypal_capture_id = p_capture where id = o.id;
  if o.enrollment_id is not null then
    update enrollments e set status = 'confirmed', hold_until = null, order_id = o.id
     where e.id = o.enrollment_id and e.status in ('held','expired')
       and (select count(*) from enrollments x where x.class_id = e.class_id and x.id <> e.id
              and (x.status = 'confirmed' or (x.status = 'held' and x.hold_until > now())))
           < (select capacity from group_classes where id = e.class_id);
    if found then return 'enrolled'; end if;
    update enrollments set status = 'refund_due', order_id = o.id where id = o.enrollment_id;
    return 'refund_due';  -- the class filled while paying: Alex refunds in PayPal
  end if;
  select * into p from products where code = o.product_code;
  if p.kind = 'package' then
    insert into credits (owner_id, teacher_id, product_code, minutes, total, remaining, order_id)
      values (o.buyer_id, o.teacher_id, p.code, p.minutes, p.lessons, p.lessons, o.id);
    return 'credits';
  end if;
  begin
    update bookings set status = 'confirmed', hold_until = null, paid_by = 'order', order_id = o.id
      where id = o.booking_id and status in ('held','expired');
    if found then return 'confirmed'; end if;
  exception when exclusion_violation then null;
  end;
  -- The slot was taken while the student was paying: keep the money as a lesson to book again.
  insert into credits (owner_id, teacher_id, product_code, minutes, total, remaining, order_id)
    values (o.buyer_id, o.teacher_id, p.code, p.minutes, 1, 1, o.id);
  return 'credit';
end $$;
revoke execute on function public.confirm_paid_order(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- lesson reports
create or replace function public.save_lesson_report(p_booking uuid, p_grammar text, p_pronunciation text, p_speaking_pct int, p_next_focus text)
returns public.lesson_reports language plpgsql security definer set search_path = public as $$
declare b bookings%rowtype; r lesson_reports%rowtype;
begin
  select * into b from bookings where id = p_booking;
  if not found or not (b.teacher_id = auth.uid() or is_admin()) then raise exception 'Not your lesson.' using errcode = 'P0001'; end if;
  if b.starts_at > now() then raise exception 'Write the report after the lesson.' using errcode = 'P0001'; end if;
  insert into lesson_reports (booking_id, grammar, pronunciation, speaking_pct, next_focus, written_by, updated_at)
    values (b.id, left(coalesce(p_grammar, ''), 3000), left(coalesce(p_pronunciation, ''), 3000), greatest(0, least(100, coalesce(p_speaking_pct, 0))), left(coalesce(p_next_focus, ''), 600), auth.uid(), now())
  on conflict (booking_id) do update set grammar = excluded.grammar, pronunciation = excluded.pronunciation, speaking_pct = excluded.speaking_pct,
    next_focus = excluded.next_focus, written_by = excluded.written_by, updated_at = now()
  returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------- group classes
create or replace function public.create_group_class(p_kind text, p_title text, p_about text, p_audience text, p_level text, p_first timestamptz, p_weeks int default 8)
returns public.group_classes language plpgsql security definer set search_path = public as $$
declare cfg settings%rowtype; t teachers%rowtype; c group_classes%rowtype; n int; i int; st timestamptz;
begin
  select * into cfg from settings limit 1;
  select * into t from teachers where id = auth.uid() and status = 'published';
  if not found then raise exception 'Only published teachers can create classes.' using errcode = 'P0001'; end if;
  if p_first < now() + interval '24 hours' then raise exception 'The first class must be at least 24 hours from now.' using errcode = 'P0001'; end if;
  n := case when p_kind = 'course' then greatest(2, least(16, coalesce(p_weeks, 8))) else 1 end;
  insert into group_classes (teacher_id, kind, title, about, audience, level, minutes, capacity, price_cents)
    values (t.id, case when p_kind = 'course' then 'course' else 'dropin' end, left(p_title, 80), left(coalesce(p_about, ''), 1200), coalesce(p_audience, ''), coalesce(p_level, ''),
            cfg.group_minutes, cfg.group_max, case when p_kind = 'course' then cfg.group_course_class_cents * n else cfg.group_dropin_cents end)
    returning * into c;
  for i in 0 .. n - 1 loop
    -- same wall clock time every week in the teacher's time zone
    st := ((p_first at time zone t.time_zone) + make_interval(days => 7 * i)) at time zone t.time_zone;
    if exists (select 1 from get_busy(t.id, st, st + make_interval(mins => cfg.group_minutes))) then
      raise exception 'One of those class times overlaps a lesson, time off or another class.' using errcode = 'P0001';
    end if;
    insert into group_sessions (class_id, starts_at, ends_at) values (c.id, st, st + make_interval(mins => cfg.group_minutes));
  end loop;
  return c;
end $$;

create or replace function public.enroll_class(p_class uuid, p_learner uuid default null) returns public.enrollments
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cfg settings%rowtype; c group_classes%rowtype; first_start timestamptz; e enrollments%rowtype;
begin
  if me is null then raise exception 'Please log in first.' using errcode = 'P0001'; end if;
  if not has_agreed(me, 'student') then raise exception 'Sign the student agreement first.' using errcode = 'P0001'; end if;
  select * into cfg from settings limit 1;
  select * into c from group_classes where id = p_class and status = 'published' for update;
  if not found then raise exception 'That class is not open for booking.' using errcode = 'P0001'; end if;
  select min(starts_at) into first_start from group_sessions where class_id = c.id;
  if first_start < now() + make_interval(hours => cfg.min_notice_hours) then
    raise exception 'Classes can be joined up to % hours before the first class.', cfg.min_notice_hours using errcode = 'P0001'; end if;
  if p_learner is not null and not exists (select 1 from learners where id = p_learner and owner_id = me) then
    raise exception 'Choose one of your learners.' using errcode = 'P0001'; end if;
  update enrollments set status = 'expired' where class_id = c.id and status = 'held' and hold_until <= now();
  if exists (select 1 from enrollments where class_id = c.id and student_id = me and learner_id is not distinct from p_learner and status in ('held','confirmed')) then
    raise exception 'Already booked into this class.' using errcode = 'P0001'; end if;
  if (select count(*) from enrollments where class_id = c.id and status in ('held','confirmed')) >= c.capacity then
    raise exception 'This class is full.' using errcode = 'P0001'; end if;
  insert into enrollments (class_id, student_id, learner_id, status, hold_until, price_cents)
    values (c.id, me, p_learner, 'held', now() + make_interval(mins => cfg.hold_minutes), c.price_cents) returning * into e;
  return e;
end $$;

-- Group classes are held no matter how many come. A student who cannot attend a drop-in class may move to another one
-- the same week (12 hours ahead); otherwise the seat is used. Only Alex can mark a seat for a refund.
create or replace function public.cancel_enrollment(p_enrollment uuid) returns public.enrollments
language plpgsql security definer set search_path = public as $$
declare e enrollments%rowtype;
begin
  select * into e from enrollments where id = p_enrollment and (student_id = auth.uid() or is_admin()) for update;
  if not found or e.status not in ('held','confirmed') then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  update enrollments set status = case when status = 'held' then 'cancelled' when is_admin() then 'refund_due' else 'charged' end where id = e.id returning * into e;
  return e;
end $$;

create or replace function public.move_enrollment(p_enrollment uuid, p_class uuid) returns public.enrollments
language plpgsql security definer set search_path = public as $$
declare cfg settings%rowtype; e enrollments%rowtype; c0 group_classes%rowtype; c group_classes%rowtype; s0 timestamptz; s1 timestamptz; z text; lim timestamptz; n enrollments%rowtype;
begin
  select * into cfg from settings limit 1;
  select * into e from enrollments where id = p_enrollment and student_id = auth.uid() and status = 'confirmed' for update;
  if not found then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  select * into c0 from group_classes where id = e.class_id;
  select * into c from group_classes where id = p_class and status = 'published' for update;
  if not found or c.id = c0.id or c0.kind <> 'dropin' or c.kind <> 'dropin' or c.price_cents <> e.price_cents then raise exception 'You can move to another drop-in class at the same price.' using errcode = 'P0001'; end if;
  select min(starts_at) into s0 from group_sessions where class_id = c0.id; select min(starts_at) into s1 from group_sessions where class_id = c.id;
  if s0 - now() < make_interval(hours => cfg.cancel_notice_hours) or s1 - now() < make_interval(hours => cfg.min_notice_hours) then raise exception 'Seats can be moved up to % hours before the class.', cfg.cancel_notice_hours using errcode = 'P0001'; end if;
  select time_zone into z from profiles where id = e.student_id;
  lim := case when cfg.rebook_days is null then (date_trunc('week', s0 at time zone z) + interval '7 days') at time zone z else s0 + make_interval(days => cfg.rebook_days) end;
  if s1 >= lim then raise exception 'Choose a class in the same week.' using errcode = 'P0001'; end if;
  if (select count(*) from enrollments x where x.class_id = c.id and (x.status = 'confirmed' or (x.status = 'held' and x.hold_until > now()))) >= c.capacity then raise exception 'This class is full.' using errcode = 'P0001'; end if;
  if exists (select 1 from enrollments x where x.class_id = c.id and x.student_id = e.student_id and x.learner_id is not distinct from e.learner_id and x.status in ('held','confirmed')) then raise exception 'Already booked into this class.' using errcode = 'P0001'; end if;
  update enrollments set status = 'moved' where id = e.id;
  insert into enrollments (class_id, student_id, learner_id, status, price_cents, order_id) values (c.id, e.student_id, e.learner_id, 'confirmed', e.price_cents, e.order_id) returning * into n;
  return n;
end $$;

create or replace function public.cancel_class(p_class uuid) returns public.group_classes
language plpgsql security definer set search_path = public as $$
declare c group_classes%rowtype;
begin
  select * into c from group_classes where id = p_class and (teacher_id = auth.uid() or is_admin()) for update;
  if not found then raise exception 'Not your class.' using errcode = 'P0001'; end if;
  update group_classes set status = 'cancelled' where id = c.id returning * into c;
  update enrollments set status = 'refund_due' where class_id = c.id and status = 'confirmed';
  update enrollments set status = 'cancelled' where class_id = c.id and status = 'held';
  return c;
end $$;

-- Public class list with seats left (no student names).
create or replace function public.list_classes() returns table (
  id uuid, teacher_id uuid, teacher_name text, teacher_slug text, teacher_color text, teacher_photo text, kind text, title text, about text, audience text, level text,
  minutes int, capacity int, price_cents int, starts timestamptz[], seats_left int)
language sql stable security definer set search_path = public as $$
  select c.id, c.teacher_id, t.display_name, t.slug, t.color, t.photo_url, c.kind, c.title, c.about, c.audience, c.level, c.minutes, c.capacity, c.price_cents,
         (select array_agg(s.starts_at order by s.starts_at) from group_sessions s where s.class_id = c.id),
         greatest(0, c.capacity - (select count(*) from enrollments e where e.class_id = c.id and (e.status = 'confirmed' or (e.status = 'held' and e.hold_until > now()))))::int
  from group_classes c join teachers t on t.id = c.teacher_id
  where c.status = 'published' and t.status = 'published'
    and (select max(s.ends_at) from group_sessions s where s.class_id = c.id) > now()
  order by (select min(s.starts_at) from group_sessions s where s.class_id = c.id);
$$;

-- A student's or parent's group bookings, with the Meet link.
create or replace function public.my_group_sessions() returns table (
  enrollment_id uuid, class_id uuid, title text, kind text, teacher_name text, teacher_slug text, learner_name text, class_status text,
  starts timestamptz[], minutes int, meet_link text, can_cancel boolean)
language sql stable security definer set search_path = public as $$
  select e.id, c.id, c.title, c.kind, t.display_name, t.slug, l.first_name, c.status,
         (select array_agg(s.starts_at order by s.starts_at) from group_sessions s where s.class_id = c.id), c.minutes,
         case when c.status = 'published' then tp.meet_link end,
         (select min(s.starts_at) from group_sessions s where s.class_id = c.id) - now() >= make_interval(hours => (select cancel_notice_hours from settings limit 1))
  from enrollments e join group_classes c on c.id = e.class_id join teachers t on t.id = c.teacher_id
  left join learners l on l.id = e.learner_id left join teacher_private tp on tp.teacher_id = c.teacher_id
  where e.student_id = auth.uid() and e.status = 'confirmed';
$$;

-- A teacher's classes with their rosters (first name, age, level only).
create or replace function public.my_teaching_classes() returns table (
  id uuid, kind text, title text, about text, audience text, level text, minutes int, capacity int, price_cents int, status text, starts timestamptz[], roster text[])
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.title, c.about, c.audience, c.level, c.minutes, c.capacity, c.price_cents, c.status,
         (select array_agg(s.starts_at order by s.starts_at) from group_sessions s where s.class_id = c.id),
         (select coalesce(array_agg(coalesce(l.first_name || ' (' || concat_ws(', ', l.age_group, l.level) || ')', p.full_name)), '{}')
            from enrollments e join profiles p on p.id = e.student_id left join learners l on l.id = e.learner_id
           where e.class_id = c.id and e.status = 'confirmed')
  from group_classes c where c.teacher_id = auth.uid() or is_admin()
  order by c.created_at desc;
$$;

-- Teacher invites: Alex creates a code, the teacher signs up and redeems it.
-- One-time access code: last name plus random characters, works once, only with the invited email, for 7 days.
drop function if exists public.create_invite(text);
create or replace function public.create_invite(p_email text, p_last_name text) returns public.invites
language plpgsql security definer set search_path = public as $$
declare i invites%rowtype; ln text := left(upper(regexp_replace(coalesce(p_last_name, ''), '[^a-zA-Z]', '', 'g')), 12);
begin
  if not is_admin() then raise exception 'Only the school admin can do that.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_email), '') !~ '^[^@ ]+@[^@ ]+[.][^@ ]+$' or ln = '' then raise exception 'Enter the teacher''s last name and email.' using errcode = 'P0001'; end if;
  insert into invites (code, email, created_by, expires_at)
    select ln || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)), lower(trim(p_email)), auth.uid(), now() + make_interval(days => invite_days) from settings
    returning * into i;
  return i;
end $$;

create or replace function public.redeem_invite(p_code text, p_name text) returns public.teachers
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  i invites%rowtype;
  t teachers%rowtype;
  base text;
begin
  if me is null then raise exception 'Please log in first.' using errcode = 'P0001'; end if;
  select * into i from invites where code = upper(trim(p_code)) and used_by is null and expires_at > now() for update;
  if not found or i.email is distinct from (select lower(email) from profiles where id = me) then
    raise exception 'That access code is not valid for this email, has expired or has been used.' using errcode = 'P0001'; end if;
  perform set_config('app.allow_role_change', 'on', true);
  update profiles set role = case when role = 'admin' then 'admin' else 'teacher' end, full_name = coalesce(nullif(p_name, ''), full_name), time_zone = 'Asia/Manila' where id = me;
  base := trim(both '-' from regexp_replace(lower(coalesce(nullif(p_name, ''), 'teacher')), '[^a-z0-9]+', '-', 'g'));
  insert into teachers (id, slug, display_name) values (me, left(coalesce(nullif(base, ''), 'teacher'), 50) || '-' || substr(md5(me::text), 1, 4), coalesce(p_name, ''))
    on conflict (id) do nothing;
  insert into teacher_private (teacher_id) values (me) on conflict do nothing;
  update invites set used_by = me, used_at = now() where code = i.code;
  select * into t from teachers where id = me;
  return t;
end $$;

-- Monthly pay report (months follow settings.payout_time_zone).
drop function if exists public.payout_report(text);
create or replace function public.payout_report(p_month text) returns table (
  teacher_id uuid, name text, lessons bigint, minutes bigint, amount_cents bigint, fees_cents bigint, paid_at timestamptz)
language sql volatile security definer set search_path = public as $$
  select settle_due();
  with cfg as (select * from settings limit 1),
  work as (
    -- taught, student absent, or charged to the student: the teacher is paid for all three
    select b.teacher_id, b.minutes, b.teacher_pay_cents as pay
      from bookings b, cfg
     where b.status in ('completed','no_show','charged') and b.ends_at < now() and to_char(b.starts_at at time zone cfg.payout_time_zone, 'YYYY-MM') = p_month
    union all
    select c.teacher_id, c.minutes,
           cfg.group_teacher_class_cents + cfg.group_teacher_student_cents * (select count(*) from enrollments e where e.class_id = c.id and e.status in ('confirmed','charged'))
      from group_sessions s join group_classes c on c.id = s.class_id, cfg
     where c.status = 'published' and s.status = 'planned' and s.ends_at < now() and to_char(s.starts_at at time zone cfg.payout_time_zone, 'YYYY-MM') = p_month
  ),
  w as (select teacher_id, count(*) n, sum(minutes) m, sum(pay) p from work group by 1),
  f as (select f.teacher_id, sum(f.cents) c from teacher_charges f, cfg where f.waived_at is null and to_char(f.created_at at time zone cfg.payout_time_zone, 'YYYY-MM') = p_month group by 1)
  select t.id, t.display_name, coalesce(w.n, 0)::bigint, coalesce(w.m, 0)::bigint, greatest(0, coalesce(w.p, 0) - coalesce(f.c, 0))::bigint, coalesce(f.c, 0)::bigint, po.paid_at
  from teachers t left join w on w.teacher_id = t.id left join f on f.teacher_id = t.id
  left join payouts po on po.teacher_id = t.id and po.month = p_month
  where t.tier = 'team' and (is_admin() or t.id = auth.uid()) and (w.n is not null or f.c is not null)
  order by t.display_name;
$$;

-- ---------------------------------------------------------------- row level security
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.learners enable row level security;
alter table public.teachers enable row level security;
alter table public.teacher_private enable row level security;
alter table public.availability_rules enable row level security;
alter table public.time_off enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.credits enable row level security;
alter table public.bookings enable row level security;
alter table public.payouts enable row level security;
alter table public.invites enable row level security;
alter table public.lesson_reports enable row level security;
alter table public.group_classes enable row level security;
alter table public.group_sessions enable row level security;
alter table public.enrollments enable row level security;
alter table public.teacher_charges enable row level security;
alter table public.sick_days enable row level security;
alter table public.issues enable row level security;
alter table public.agreements enable row level security;
alter table public.teacher_changes enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy "settings readable" on public.settings for select using (true);
create policy "settings admin" on public.settings for update using (is_admin());

create policy "profile self read" on public.profiles for select using (id = auth.uid() or is_admin());
create policy "profile self update" on public.profiles for update using (id = auth.uid() or is_admin());

create policy "learners own" on public.learners for all using (owner_id = auth.uid() or is_admin()) with check (owner_id = auth.uid() or is_admin());
create policy "learners teacher read" on public.learners for select using (exists (select 1 from bookings b where b.learner_id = learners.id and b.teacher_id = auth.uid()));

create policy "teachers public read" on public.teachers for select using (status = 'published' or id = auth.uid() or is_admin());
create policy "teachers self update" on public.teachers for update using (id = auth.uid() or is_admin());

create policy "private self" on public.teacher_private for all using (teacher_id = auth.uid() or is_admin()) with check (teacher_id = auth.uid() or is_admin());

create policy "rules public read" on public.availability_rules for select using (exists (select 1 from teachers t where t.id = teacher_id and (t.status = 'published' or t.id = auth.uid())) or is_admin());
create policy "rules self write" on public.availability_rules for all using (teacher_id = auth.uid() or is_admin()) with check (teacher_id = auth.uid() or is_admin());

create policy "time off self" on public.time_off for all using (teacher_id = auth.uid() or is_admin()) with check (teacher_id = auth.uid() or is_admin());

create policy "products readable" on public.products for select using (true);
create policy "products admin" on public.products for all using (is_admin()) with check (is_admin());

create policy "orders own read" on public.orders for select using (buyer_id = auth.uid() or is_admin());
create policy "credits own read" on public.credits for select using (owner_id = auth.uid() or is_admin());
create policy "bookings involved read" on public.bookings for select using (student_id = auth.uid() or teacher_id = auth.uid() or is_admin());
create policy "payouts read" on public.payouts for select using (teacher_id = auth.uid() or is_admin());
create policy "payouts admin" on public.payouts for all using (is_admin()) with check (is_admin());
create policy "invites admin" on public.invites for select using (is_admin());
create policy "reports involved read" on public.lesson_reports for select using (exists (select 1 from bookings b where b.id = booking_id and (b.student_id = auth.uid() or b.teacher_id = auth.uid())) or is_admin());
create policy "classes read" on public.group_classes for select using (status = 'published' or teacher_id = auth.uid() or is_admin());
create policy "classes admin update" on public.group_classes for update using (is_admin());
create policy "sessions read" on public.group_sessions for select using (exists (select 1 from group_classes c where c.id = class_id and (c.status = 'published' or c.teacher_id = auth.uid())) or is_admin());
create policy "enrollments own read" on public.enrollments for select using (student_id = auth.uid() or is_admin());

create policy "charges read" on public.teacher_charges for select using (teacher_id = auth.uid() or is_admin());
create policy "charges admin" on public.teacher_charges for update using (is_admin());
create policy "sick read" on public.sick_days for select using (teacher_id = auth.uid() or is_admin());
create policy "issues read" on public.issues for select using (opened_by = auth.uid() or is_admin());
create policy "agreements read" on public.agreements for select using (user_id = auth.uid() or is_admin());
create policy "changes read" on public.teacher_changes for select using (teacher_id = auth.uid() or is_admin());
create policy "changes withdraw" on public.teacher_changes for delete using (teacher_id = auth.uid());

-- Column-level limits: signed-in users can only touch these columns directly.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, time_zone, account_type) on public.profiles to authenticated;
revoke insert, update, delete on public.teachers from authenticated, anon;
grant update (display_name, headline, country, languages, about, specialties, video_url, photo_url, time_zone, lesson_lengths, status) on public.teachers to authenticated;
revoke insert, update, delete on public.orders, public.credits, public.bookings, public.invites from authenticated, anon;
revoke insert, update, delete on public.lesson_reports, public.group_sessions, public.enrollments from authenticated, anon;
revoke insert, delete on public.group_classes from authenticated, anon;
revoke update on public.group_classes from authenticated, anon;
grant update (status) on public.group_classes to authenticated;  -- admin only, by policy

revoke insert, update, delete on public.teacher_charges, public.sick_days, public.issues, public.agreements from authenticated, anon;
revoke insert, update on public.teacher_changes from authenticated, anon;
grant update (waived_at) on public.teacher_charges to authenticated;  -- admin only, by policy
revoke execute on function public.return_credit(public.bookings), public.add_fee(public.bookings) from public, anon, authenticated;

grant execute on function public.rebook_deadline(uuid), public.move_booking(uuid, timestamptz, uuid), public.take_lesson_back(uuid), public.take_sick_day(date), public.sick_days_left(date),
  public.join_lesson(uuid), public.report_issue(uuid, text, text), public.decide_issue(uuid, boolean, text), public.decide_changes(uuid, boolean, text), public.sign_agreement(text, text),
  public.has_agreed(uuid, text), public.move_enrollment(uuid, uuid) to authenticated;
grant execute on function public.book_lesson(uuid, timestamptz, text, uuid, boolean) to authenticated;
grant execute on function public.save_lesson_report(uuid, text, text, int, text) to authenticated;
grant execute on function public.create_group_class(text, text, text, text, text, timestamptz, int) to authenticated;
grant execute on function public.enroll_class(uuid, uuid) to authenticated;
grant execute on function public.cancel_enrollment(uuid) to authenticated;
grant execute on function public.cancel_class(uuid) to authenticated;
grant execute on function public.list_classes() to anon, authenticated;
grant execute on function public.my_group_sessions() to authenticated;
grant execute on function public.my_teaching_classes() to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.mark_lesson(uuid, text) to authenticated;
grant execute on function public.my_lessons() to authenticated;
grant execute on function public.create_invite(text, text) to authenticated;
grant execute on function public.redeem_invite(text, text) to authenticated;
grant execute on function public.payout_report(text) to authenticated;
grant execute on function public.get_busy(uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.demo_used(uuid) to authenticated;

-- ---------------------------------------------------------------- storage for teacher photos
-- In Supabase: Storage > New bucket > name "avatars" > Public. Then run this policy:
-- create policy "avatar upload own" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
-- There is no update policy on purpose: a photo Alex approved can never be swapped behind the same address.

-- ---------------------------------------------------------------- hourly clean up
-- In Supabase: Database > Extensions > turn on pg_cron, then run:
--   select cron.schedule('settle-lessons', '5 * * * *', 'select public.settle_due()');

-- ---------------------------------------------------------------- make yourself admin
-- After you sign up on the site with americanstylee@eslamericanstylee.com, run:
--   update public.profiles set role = 'admin' where email = 'americanstylee@eslamericanstylee.com';
--   insert into public.teachers (id, slug, display_name, tier, lesson_lengths, status, time_zone)
--     select id, 'alex', 'Alex Heitzman', 'founder', '{50}', 'published', 'Asia/Ho_Chi_Minh' from public.profiles where email = 'americanstylee@eslamericanstylee.com'
--     on conflict (id) do nothing;
--   insert into public.teacher_private (teacher_id) select id from public.profiles where email = 'americanstylee@eslamericanstylee.com' on conflict do nothing;
