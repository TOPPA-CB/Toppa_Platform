-- Access model: the ONE place Toppa's "who can do what to which game" rules live (ADR 0006).
-- Apps ask the database with public.can(); row-level security uses the same function.
-- Tested against packages/auth/test/policy-matrix.json (packages/auth/src/policy-matrix.test.ts).
--
-- Only the tables the access rules need. Other columns arrive with the stage that needs them.

-- ── Organisations ────────────────────────────────────────────────────────────────────────

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Za-z0-9]+$'),
  name text not null
);

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Za-z0-9]+$'),
  name text not null
);

create table public.club_leagues (
  club_id uuid not null references public.clubs (id),
  league_id uuid not null references public.leagues (id),
  primary key (club_id, league_id)
);

-- One row per role a person holds. Toppa roles have no club; league_admin has a league.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  role text not null check (
    role in ('toppa_admin', 'toppa_staff', 'toppa_analyst', 'operator',
             'club_admin', 'coach', 'player', 'league_admin')
  ),
  club_id uuid references public.clubs (id),
  league_id uuid references public.leagues (id),
  -- The club's one Super Admin (a club_admin) runs the club account and hands out seats.
  is_super_admin boolean not null default false,
  -- Free Toppa Live seat on paid games: coaches and club admins only, at most 5 per club.
  live_seat boolean not null default false,
  -- Maintained by the downloads counter (Stage 5); false once the package limit is used.
  within_download_limit boolean not null default true,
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

-- Exactly one Super Admin per club (the club can have none until it's set up).
create unique index memberships_one_super_admin_per_club
  on public.memberships (club_id) where is_super_admin;

create function public.enforce_live_seat_cap() returns trigger
language plpgsql as $$
begin
  if new.live_seat and (
    select count(*) from public.memberships
    where club_id = new.club_id and live_seat and id <> new.id
  ) >= 5 then
    raise exception 'club % already has 5 free Toppa Live seats', new.club_id
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger memberships_live_seat_cap
  before insert or update of live_seat, club_id on public.memberships
  for each row execute function public.enforce_live_seat_cap();

-- ── Games ────────────────────────────────────────────────────────────────────────────────

create table public.fixtures (
  id uuid primary key default gen_random_uuid(),
  visibility text not null check (visibility in ('public', 'paid', 'club', 'private')),
  -- Takedown (e.g. a child-safety request): only Toppa admin and staff can reach it.
  is_withdrawn boolean not null default false,
  -- Operators can score between these times and upload until uploads_until.
  live_from timestamptz,
  live_until timestamptz,
  uploads_until timestamptz,
  check (live_until is null or live_from is null or live_until > live_from)
);

-- Clubs that booked Toppa for this game (one or both teams).
create table public.fixture_clients (
  fixture_id uuid not null references public.fixtures (id),
  club_id uuid not null references public.clubs (id),
  -- Over the club's storage hours after the 7-day grace: the game shows in the club's Hub
  -- as a locked, greyed-out card until footage is deleted or the club upgrades.
  hub_locked boolean not null default false,
  primary key (fixture_id, club_id)
);

-- Footage shared with another club or a whole league (review only, never analysis).
create table public.fixture_shares (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.fixtures (id),
  club_id uuid references public.clubs (id),
  league_id uuid references public.leagues (id),
  check ((club_id is null) <> (league_id is null))
);

-- What a person has bought, resolved to games (passes expand to one row per game).
create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  fixture_id uuid not null references public.fixtures (id),
  kind text not null check (kind in ('watch', 'download')),
  created_at timestamptz not null default now()
);

create index entitlements_user_fixture_idx on public.entitlements (user_id, fixture_id);

create table public.operator_assignments (
  user_id uuid not null,
  fixture_id uuid not null references public.fixtures (id),
  primary key (user_id, fixture_id)
);

-- ── The rules ────────────────────────────────────────────────────────────────────────────

-- Can the signed-in person do p_action to game p_fixture? p_owner_club says whose analysis,
-- for read_analysis and write_analysis. Deny by default; an unknown action is an error.
create function public.can(p_action text, p_fixture uuid, p_owner_club uuid default null)
returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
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

  is_admin := exists (select 1 from public.memberships where user_id = uid and role = 'toppa_admin');
  is_staff := exists (select 1 from public.memberships where user_id = uid and role = 'toppa_staff');
  is_analyst := exists (select 1 from public.memberships where user_id = uid and role = 'toppa_analyst');

  -- Withdrawn first, before any other rule.
  if f.is_withdrawn and not (is_admin or is_staff) then return false; end if;
  if is_admin then return true; end if;

  case p_action
  when 'watch' then
    if f.visibility = 'public' or is_staff or is_analyst then return true; end if;
    if f.visibility = 'paid' then
      return exists (select 1 from public.entitlements e
                     where e.user_id = uid and e.fixture_id = f.id)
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
    return is_staff or is_analyst
      or exists (select 1 from public.memberships m
                 join public.fixture_clients c on c.club_id = m.club_id and c.fixture_id = f.id
                 where m.user_id = uid and m.role in ('coach', 'club_admin') and not c.hub_locked)
      or exists (select 1 from public.memberships m
                 join public.fixture_shares s on s.club_id = m.club_id and s.fixture_id = f.id
                 where m.user_id = uid and m.role in ('coach', 'club_admin'))
      or exists (select 1 from public.memberships m
                 join public.club_leagues cl on cl.club_id = m.club_id
                 join public.fixture_shares s on s.league_id = cl.league_id and s.fixture_id = f.id
                 where m.user_id = uid and m.role in ('coach', 'club_admin'))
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
                 where m.user_id = uid and m.role in ('coach', 'club_admin')
                   and not c.hub_locked and m.within_download_limit);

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

-- Games in the signed-in person's Analysis Hub. Locked games (club over its storage hours)
-- still appear, greyed out with a padlock, so the club knows they're there.
create function public.hub_games()
returns table (fixture_id uuid, locked boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.fixture_id, bool_and(c.hub_locked)
  from public.memberships m
  join public.fixture_clients c on c.club_id = m.club_id
  join public.fixtures f on f.id = c.fixture_id and not f.is_withdrawn
  where m.user_id = auth.uid() and m.role in ('coach', 'club_admin')
  group by c.fixture_id
  union
  select s.fixture_id, false
  from public.fixture_shares s
  join public.fixtures f on f.id = s.fixture_id and not f.is_withdrawn
  where public.can('review', s.fixture_id)
    and not exists (select 1 from public.memberships m
                    join public.fixture_clients c on c.club_id = m.club_id
                    where m.user_id = auth.uid() and c.fixture_id = s.fixture_id)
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

-- Club and league names are not secret.
create policy clubs_read on public.clubs for select using (true);
create policy leagues_read on public.leagues for select using (true);

create policy memberships_read_own on public.memberships for select
  using (user_id = auth.uid());
create policy entitlements_read_own on public.entitlements for select
  using (user_id = auth.uid());
create policy operator_assignments_read_own on public.operator_assignments for select
  using (user_id = auth.uid());

create policy fixtures_read on public.fixtures for select using (
  public.can('watch', id) or public.can('review', id)
  or exists (select 1 from public.hub_games() h where h.fixture_id = id)
);

-- Writes happen only in server code using the service role, which bypasses RLS, after
-- checking can(). No insert/update/delete policies exist on purpose.
