-- Access model: the ONE place Toppa's "who can do what to which game" rules live (ADR 0006).
-- Apps ask the database with public.can(). Row-level security and hub_games() use set-based
-- versions of the same rules for speed; the test suite proves, for every persona and game,
-- that what RLS shows equals what can() and hub_games() allow, so they can't drift apart.
-- Tested against packages/auth/test/policy-matrix.json (packages/auth/src/policy-matrix.test.ts).
--
-- A paid download includes watching: checkout writes both a 'watch' and a 'download'
-- entitlement row, so can('watch') only ever needs to look for kind = 'watch'.
--
-- Note: user_id columns omit a hard FK to auth.users(id) here so PGlite runs the migration
-- directly without mocking GoTrue internal tables; Stage 0 auth migration adds the FK or trigger.

-- Internal helpers live in app_hidden, which the Supabase API (PostgREST) does not expose:
-- only public.can(), public.can_manage_club() and public.hub_games() are callable over HTTP.
create schema if not exists app_hidden;

-- ── Organisations ────────────────────────────────────────────────────────────────────────

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Za-z0-9]+$'),
  name text not null,
  -- Maintained by the club package downloads counter (Stage 5); false once club limit is used.
  within_download_limit boolean not null default true
);

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Za-z0-9]+$'),
  name text not null
);

create table public.club_leagues (
  club_id uuid not null references public.clubs (id) on delete cascade,
  league_id uuid not null references public.leagues (id) on delete cascade,
  primary key (club_id, league_id)
);

create index club_leagues_league_club_idx on public.club_leagues (league_id, club_id);

-- One row per role a person holds. Toppa roles have no club; league_admin has a league.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  role text not null check (
    role in ('toppa_admin', 'toppa_staff', 'toppa_analyst', 'operator',
             'club_admin', 'coach', 'player', 'league_admin')
  ),
  club_id uuid references public.clubs (id) on delete cascade,
  league_id uuid references public.leagues (id) on delete cascade,
  -- The club's one Super Admin (a club_admin) runs the club account and hands out seats.
  is_super_admin boolean not null default false,
  -- Free Toppa Live seat on paid games: coaches and club admins only, at most 5 per club.
  live_seat boolean not null default false,
  check (
    case
      when role in ('club_admin', 'coach', 'player') then club_id is not null and league_id is null
      when role = 'league_admin' then league_id is not null and club_id is null
      else club_id is null and league_id is null
    end
  ),
  check (not live_seat or role in ('coach', 'club_admin')),
  check (not is_super_admin or role = 'club_admin')
);

create index memberships_user_idx on public.memberships (user_id);
create index memberships_club_idx on public.memberships (club_id) where club_id is not null;
create index memberships_league_idx on public.memberships (league_id) where league_id is not null;

-- At most one Super Admin per club (none until the club account is set up).
create unique index memberships_one_super_admin_per_club
  on public.memberships (club_id) where is_super_admin;

-- Runs as the owner so the club-row lock works whoever writes the membership.
create function app_hidden.enforce_live_seat_cap() returns trigger
language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if new.live_seat then
    -- Lock the parent club row so concurrent transactions cannot exceed 5 seats.
    perform 1 from public.clubs where id = new.club_id for update;
    if (
      select count(*) from public.memberships
      where club_id = new.club_id and live_seat and id is distinct from new.id
    ) >= 5 then
      raise exception 'club % already has 5 free Toppa Live seats', new.club_id
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger memberships_live_seat_cap
  before insert or update of live_seat, club_id on public.memberships
  for each row execute function app_hidden.enforce_live_seat_cap();

-- ── Games ────────────────────────────────────────────────────────────────────────────────

create table public.fixtures (
  id uuid primary key default gen_random_uuid(),
  visibility text not null check (visibility in ('public', 'paid', 'club', 'private')),
  -- Takedown (e.g. a child-safety request): only MFA-verified Toppa admin and staff can reach it.
  is_withdrawn boolean not null default false,
  -- Operators can score between these times and upload until uploads_until.
  live_from timestamptz,
  live_until timestamptz,
  uploads_until timestamptz,
  check (live_until is null or live_from is null or live_until > live_from)
);

create index fixtures_public_visible_idx
  on public.fixtures (id) where not is_withdrawn and visibility = 'public';

-- Clubs that booked Toppa for this game (one or both teams).
create table public.fixture_clients (
  fixture_id uuid not null references public.fixtures (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete restrict,
  -- Over the club's storage hours after the 7-day grace: the game shows in the club's Hub
  -- as a locked, greyed-out card until footage is deleted or the club upgrades.
  hub_locked boolean not null default false,
  locked_reason text check (locked_reason in ('storage_quota', 'manual')),
  primary key (fixture_id, club_id)
);

create index fixture_clients_club_fixture_idx on public.fixture_clients (club_id, fixture_id);

-- Footage shared with another club or a whole league (review only, never analysis).
create table public.fixture_shares (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.fixtures (id) on delete cascade,
  club_id uuid references public.clubs (id) on delete cascade,
  league_id uuid references public.leagues (id) on delete cascade,
  check ((club_id is null) <> (league_id is null))
);

create index fixture_shares_fixture_idx on public.fixture_shares (fixture_id);
create unique index fixture_shares_fixture_club_uidx
  on public.fixture_shares (fixture_id, club_id) where club_id is not null;
create unique index fixture_shares_fixture_league_uidx
  on public.fixture_shares (fixture_id, league_id) where league_id is not null;
create index fixture_shares_club_fixture_idx
  on public.fixture_shares (club_id, fixture_id) where club_id is not null;
create index fixture_shares_league_fixture_idx
  on public.fixture_shares (league_id, fixture_id) where league_id is not null;

-- What a person has bought, resolved to games (passes expand to one row per game).
create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  fixture_id uuid not null references public.fixtures (id) on delete restrict,
  kind text not null check (kind in ('watch', 'download')),
  created_at timestamptz not null default now()
);

create unique index entitlements_user_fixture_kind_uidx
  on public.entitlements (user_id, fixture_id, kind);
create index entitlements_fixture_idx on public.entitlements (fixture_id);

create table public.operator_assignments (
  user_id uuid not null,
  fixture_id uuid not null references public.fixtures (id) on delete cascade,
  primary key (user_id, fixture_id)
);

create index operator_assignments_fixture_idx on public.operator_assignments (fixture_id);

-- ── Helper predicates & the rules ────────────────────────────────────────────────────────

-- True only when signed in with MFA (aal2) as toppa_admin or toppa_staff.
create function app_hidden.has_staff_access()
returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
     and exists (
       select 1 from public.memberships
       where user_id = auth.uid() and role in ('toppa_admin', 'toppa_staff')
     );
$$;

create function app_hidden.is_toppa_analyst()
returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.memberships
    where user_id = auth.uid() and role = 'toppa_analyst'
  );
$$;

-- Club-level administration (members, 5 free Toppa Live seats, sharing, storage):
-- allowed for MFA-verified Toppa admin/staff or that club's single Super Admin.
create function public.can_manage_club(p_club uuid)
returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_hidden.has_staff_access()
      or exists (
        select 1 from public.memberships
        where user_id = auth.uid()
          and club_id = p_club
          and role = 'club_admin'
          and is_super_admin
      );
$$;

-- Can the signed-in person do p_action to game p_fixture? p_owner_club says whose analysis,
-- for read_analysis and write_analysis. Deny by default; an unknown action is an error.
create function public.can(p_action text, p_fixture uuid, p_owner_club uuid default null)
returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  has_mfa boolean := coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
  f public.fixtures;
  is_admin boolean;
  is_staff boolean;
  is_analyst boolean;
begin
  if p_action not in ('watch', 'review', 'read_analysis', 'write_analysis', 'download',
                      'download_original', 'manage_fixture', 'upload_asset', 'score_live') then
    raise exception 'unknown action %', p_action using errcode = 'invalid_parameter_value';
  end if;

  select * into f from public.fixtures where id = p_fixture;
  if not found then return false; end if;

  -- Fast exit for anonymous visitors without touching memberships.
  if uid is null then
    return p_action = 'watch' and not f.is_withdrawn and f.visibility = 'public';
  end if;

  is_admin := has_mfa and exists (
    select 1 from public.memberships where user_id = uid and role = 'toppa_admin'
  );
  is_staff := has_mfa and exists (
    select 1 from public.memberships where user_id = uid and role = 'toppa_staff'
  );
  is_analyst := exists (
    select 1 from public.memberships where user_id = uid and role = 'toppa_analyst'
  );

  -- Withdrawn first, before any other rule.
  if f.is_withdrawn and not (is_admin or is_staff) then return false; end if;
  if is_admin then return true; end if;

  case p_action
  when 'watch' then
    if f.visibility = 'public' or is_staff or is_analyst then return true; end if;
    if f.visibility = 'paid' then
      return exists (select 1 from public.entitlements e
                     where e.user_id = uid and e.fixture_id = f.id and e.kind = 'watch')
          or exists (select 1 from public.memberships m
                     join public.fixture_clients c on c.club_id = m.club_id and c.fixture_id = f.id
                     where m.user_id = uid and m.role in ('coach', 'club_admin') and m.live_seat);
    end if;
    if f.visibility = 'club' then
      return exists (select 1 from public.memberships m
                     join public.fixture_clients c on c.club_id = m.club_id and c.fixture_id = f.id
                     where m.user_id = uid);
    end if;
    return exists (select 1 from public.memberships m  -- private
                   join public.fixture_clients c on c.club_id = m.club_id and c.fixture_id = f.id
                   where m.user_id = uid and m.role in ('coach', 'club_admin'));

  when 'review' then
    -- Players wait for the Stage 5 privacy sign-off.
    -- Note: a club whose own fixture_clients row is hub_locked cannot bypass its storage lock
    -- via a club or league share on that same membership.
    return is_staff or is_analyst
      or exists (select 1 from public.memberships m
                 join public.fixture_clients c on c.club_id = m.club_id and c.fixture_id = f.id
                 where m.user_id = uid and m.role in ('coach', 'club_admin') and not c.hub_locked)
      or exists (select 1 from public.memberships m
                 join public.fixture_shares s on s.club_id = m.club_id and s.fixture_id = f.id
                 left join public.fixture_clients fc
                   on fc.fixture_id = f.id and fc.club_id = m.club_id
                 where m.user_id = uid and m.role in ('coach', 'club_admin')
                   and coalesce(fc.hub_locked, false) = false)
      or exists (select 1 from public.memberships m
                 join public.club_leagues cl on cl.club_id = m.club_id
                 join public.fixture_shares s on s.league_id = cl.league_id and s.fixture_id = f.id
                 left join public.fixture_clients fc
                   on fc.fixture_id = f.id and fc.club_id = m.club_id
                 where m.user_id = uid and m.role in ('coach', 'club_admin')
                   and coalesce(fc.hub_locked, false) = false)
      or exists (select 1 from public.memberships m
                 join public.fixture_shares s on s.league_id = m.league_id and s.fixture_id = f.id
                 where m.user_id = uid and m.role = 'league_admin');

  when 'read_analysis', 'write_analysis' then
    return (p_action = 'read_analysis' and is_staff) or is_analyst
      or exists (select 1 from public.memberships m
                 join public.fixture_clients c on c.club_id = m.club_id and c.fixture_id = f.id
                 where m.user_id = uid and m.role in ('coach', 'club_admin')
                   and not c.hub_locked and m.club_id = p_owner_club);

  when 'download' then
    return is_staff or is_analyst
      or exists (select 1 from public.entitlements e
                 where e.user_id = uid and e.fixture_id = f.id and e.kind = 'download')
      or exists (select 1 from public.memberships m
                 join public.fixture_clients c on c.club_id = m.club_id and c.fixture_id = f.id
                 join public.clubs clb on clb.id = c.club_id
                 where m.user_id = uid and m.role in ('coach', 'club_admin')
                   and not c.hub_locked and clb.within_download_limit);

  when 'download_original', 'manage_fixture' then
    return is_staff;

  when 'upload_asset', 'score_live' then
    return is_staff or (
      exists (select 1 from public.memberships where user_id = uid and role = 'operator')
      and exists (select 1 from public.operator_assignments a
                  where a.user_id = uid and a.fixture_id = f.id)
      and case p_action
            when 'upload_asset' then now() <= f.uploads_until
            else now() between f.live_from and f.live_until
          end is true
    );
  end case;
end $$;

-- Pure set-based Analysis Hub listing (zero per-row public.can() calls).
-- Locked games (club over its storage hours) still appear with locked = true so the club sees them.
create function public.hub_games()
returns table (fixture_id uuid, locked boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with viewer as (
    select auth.uid() as uid
    where auth.uid() is not null
  ),
  my_clubs as (
    select m.club_id
    from public.memberships m
    join viewer v on v.uid = m.user_id
    where m.role in ('coach', 'club_admin')
  ),
  my_leagues as (
    select cl.league_id, cl.club_id
    from public.club_leagues cl
    join my_clubs mc on mc.club_id = cl.club_id
  ),
  candidate_access as (
    select c.fixture_id, c.hub_locked as is_locked
    from public.fixture_clients c
    join my_clubs mc on mc.club_id = c.club_id
    union all
    select s.fixture_id, false as is_locked
    from public.fixture_shares s
    join my_clubs mc on mc.club_id = s.club_id
    left join public.fixture_clients fc
      on fc.fixture_id = s.fixture_id and fc.club_id = mc.club_id
    where coalesce(fc.hub_locked, false) = false
    union all
    select s.fixture_id, false as is_locked
    from public.fixture_shares s
    join my_leagues ml on ml.league_id = s.league_id
    left join public.fixture_clients fc
      on fc.fixture_id = s.fixture_id and fc.club_id = ml.club_id
    where coalesce(fc.hub_locked, false) = false
    union all
    select s.fixture_id, false as is_locked
    from public.fixture_shares s
    join public.memberships m on m.league_id = s.league_id
    join viewer v on v.uid = m.user_id
    where m.role = 'league_admin'
  )
  select ca.fixture_id, bool_and(ca.is_locked) as locked
  from candidate_access ca
  join public.fixtures f on f.id = ca.fixture_id
  where not f.is_withdrawn
  group by ca.fixture_id;
$$;

-- Set-based helper evaluated ONCE per SELECT on public.fixtures for non-staff signed-in users.
create function app_hidden.readable_fixture_ids()
returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select h.fixture_id from public.hub_games() h
  union
  select e.fixture_id
  from public.entitlements e
  join public.fixtures f on f.id = e.fixture_id
  where e.user_id = auth.uid()
    and e.kind = 'watch'
    and f.visibility = 'paid'
    and not f.is_withdrawn
  union
  select c.fixture_id
  from public.memberships m
  join public.fixture_clients c on c.club_id = m.club_id
  join public.fixtures f on f.id = c.fixture_id
  where m.user_id = auth.uid()
    and not f.is_withdrawn
    and (
      f.visibility = 'club'
      or (f.visibility = 'private' and m.role in ('coach', 'club_admin'))
      or (f.visibility = 'paid' and m.role in ('coach', 'club_admin') and m.live_seat)
    );
$$;

-- ── Row-level security: deny by default; reads go through the same rules ────────────────

alter table public.clubs enable row level security;
alter table public.leagues enable row level security;
alter table public.club_leagues enable row level security;
alter table public.memberships enable row level security;
alter table public.fixtures enable row level security;
alter table public.fixture_clients enable row level security;
alter table public.fixture_shares enable row level security;
alter table public.entitlements enable row level security;
alter table public.operator_assignments enable row level security;

-- Note: club_leagues, fixture_clients, and fixture_shares intentionally have no client SELECT
-- policies in Sprint 0 (deny-by-default; accessed via SECURITY DEFINER functions or server routes).

create policy clubs_read on public.clubs for select using (true);
create policy leagues_read on public.leagues for select using (true);

create policy memberships_read_own on public.memberships for select
  using (user_id = (select auth.uid()));
create policy entitlements_read_own on public.entitlements for select
  using (user_id = (select auth.uid()));
create policy operator_assignments_read_own on public.operator_assignments for select
  using (user_id = (select auth.uid()));

create policy fixtures_read on public.fixtures for select using (
  (select app_hidden.has_staff_access())
  or (
    not is_withdrawn and (
      visibility = 'public'
      or (select app_hidden.is_toppa_analyst())
      or (
        (select auth.uid()) is not null
        and id in (select app_hidden.readable_fixture_ids())
      )
    )
  )
);

-- Writes happen only in server code using the service role, which bypasses RLS, after
-- checking can() / can_manage_club(). No insert/update/delete policies exist on purpose.

-- Permissions. Hosted Supabase grants EXECUTE on every new function to anon and
-- authenticated by default, so this block revokes everything first and then grants exactly
-- what each role needs. Any function added later must grant its own EXECUTE (AGENTS.md).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    -- Lock down future functions created in public and app_hidden on hosted Supabase.
    alter default privileges in schema public
      revoke execute on functions from public, anon, authenticated;
    alter default privileges in schema app_hidden
      revoke execute on functions from public, anon, authenticated;

    grant usage on schema app_hidden to anon, authenticated;

    revoke execute on function
      public.can(text, uuid, uuid),
      public.can_manage_club(uuid),
      public.hub_games()
    from public, anon, authenticated;

    revoke execute on function
      app_hidden.has_staff_access(),
      app_hidden.is_toppa_analyst(),
      app_hidden.readable_fixture_ids(),
      app_hidden.enforce_live_seat_cap()
    from public, anon, authenticated;

    -- Internal RLS helpers: needed by every role that SELECTs from public.fixtures,
    -- while hidden from PostgREST /rest/v1/rpc/*.
    grant execute on function
      app_hidden.has_staff_access(),
      app_hidden.is_toppa_analyst(),
      app_hidden.readable_fixture_ids()
    to anon, authenticated;

    -- Public RPCs intentionally callable by apps.
    grant execute on function
      public.can(text, uuid, uuid)
    to anon, authenticated;

    grant execute on function
      public.can_manage_club(uuid),
      public.hub_games()
    to authenticated;
  end if;
end $$;
