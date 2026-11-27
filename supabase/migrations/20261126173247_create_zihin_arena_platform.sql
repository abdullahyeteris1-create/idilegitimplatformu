-- Arena uses the platform's server-side cookie sessions. Browser database roles have no Arena grants.
create table public.arena_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[1-9][0-9]{5}$'),
  owner_hash text not null check (owner_hash ~ '^[a-f0-9]{64}$'),
  mode text not null check (mode in ('word','memory','sequence','attention')),
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  capacity smallint not null check (capacity between 2 and 6),
  seconds smallint not null check (seconds in (60,90,120,180)),
  status text not null default 'waiting' check (status in ('waiting','playing','finished','closed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '8 hours')
);
create unique index arena_rooms_open_code on public.arena_rooms (code) where status <> 'closed';
create index arena_rooms_owner_created on public.arena_rooms (owner_hash, created_at desc);

create table public.arena_room_members (
  room_id uuid not null references public.arena_rooms(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  slot smallint not null check (slot between 0 and 5),
  ready boolean not null default false,
  kicked_at timestamptz,
  primary key (room_id, student_id)
);
create unique index arena_members_open_slot on public.arena_room_members (room_id, slot) where kicked_at is null;
create index arena_members_student on public.arena_room_members (student_id);

create table public.arena_matches (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.arena_rooms(id) on delete cascade,
  mode text not null check (mode in ('word','memory','sequence','attention')),
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  seconds smallint not null check (seconds in (60,90,120,180)),
  roster jsonb not null check (jsonb_typeof(roster) = 'array' and jsonb_array_length(roster) between 2 and 6),
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  provisioned_at timestamptz,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create unique index arena_matches_active_room on public.arena_matches (room_id) where status = 'active';
create index arena_matches_room_created on public.arena_matches (room_id, created_at desc);

create table public.arena_match_results (
  match_id uuid not null references public.arena_matches(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  display_name text not null,
  slot smallint not null check (slot between 0 and 5),
  score integer not null check (score between 0 and 100000),
  correct integer not null check (correct between 0 and 1000),
  wrong integer not null check (wrong between 0 and 1000),
  accuracy smallint not null check (accuracy between 0 and 100),
  completed_tasks integer not null check (completed_tasks between 0 and 1000),
  longest_task smallint not null check (longest_task between 0 and 7),
  rank smallint not null check (rank between 1 and 6),
  primary key (match_id, student_id),
  unique (match_id, slot)
);
create index arena_results_student on public.arena_match_results (student_id);

alter table public.arena_rooms enable row level security;
alter table public.arena_rooms force row level security;
alter table public.arena_room_members enable row level security;
alter table public.arena_room_members force row level security;
alter table public.arena_matches enable row level security;
alter table public.arena_matches force row level security;
alter table public.arena_match_results enable row level security;
alter table public.arena_match_results force row level security;
revoke all on public.arena_rooms, public.arena_room_members, public.arena_matches, public.arena_match_results from public, anon, authenticated, service_role;
grant select, insert, update on public.arena_rooms, public.arena_room_members, public.arena_matches, public.arena_match_results to service_role;

create function public.arena_join_v1(p_code text, p_student uuid, p_name text)
returns uuid
language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  room public.arena_rooms%rowtype;
  candidate smallint;
  kicked timestamptz;
begin
  select * into room from public.arena_rooms r where r.code = p_code and r.status <> 'closed' for update;
  if not found or room.expires_at <= now() then raise exception 'arena_not_found'; end if;
  select m.kicked_at into kicked from public.arena_room_members m where m.room_id = room.id and m.student_id = p_student;
  if found then
    if kicked is not null then raise exception 'arena_forbidden'; end if;
    return room.id;
  end if;
  if room.status <> 'waiting' then raise exception 'arena_not_waiting'; end if;
  select candidate_slot into candidate from generate_series(0, room.capacity - 1) as candidate_slot
    where not exists (
      select 1 from public.arena_room_members m
      where m.room_id = room.id and m.slot = candidate_slot and m.kicked_at is null
    )
    order by candidate_slot limit 1;
  if candidate is null then raise exception 'arena_full'; end if;
  insert into public.arena_room_members (room_id, student_id, display_name, slot)
    values (room.id, p_student, left(trim(p_name), 80), candidate);
  return room.id;
end;
$$;

create function public.arena_ready_v1(p_room uuid, p_student uuid, p_ready boolean)
returns void
language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare room public.arena_rooms%rowtype;
begin
  select * into room from public.arena_rooms where id = p_room for update;
  if not found or room.expires_at <= now() then raise exception 'arena_not_found'; end if;
  if room.status not in ('waiting','finished') then raise exception 'arena_not_waiting'; end if;
  update public.arena_room_members set ready = p_ready
    where room_id = p_room and student_id = p_student and kicked_at is null;
  if not found then raise exception 'arena_forbidden'; end if;
end;
$$;

create function public.arena_start_v1(p_room uuid, p_owner text)
returns uuid
language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  room public.arena_rooms%rowtype;
  active_match uuid;
  lineup jsonb;
begin
  select * into room from public.arena_rooms where id = p_room for update;
  if not found or room.expires_at <= now() then raise exception 'arena_not_found'; end if;
  if room.owner_hash is distinct from p_owner then raise exception 'arena_forbidden'; end if;
  if room.status = 'playing' then
    select id into active_match from public.arena_matches where room_id = p_room and status = 'active';
    return active_match;
  end if;
  if room.status not in ('waiting','finished') then raise exception 'arena_not_waiting'; end if;
  if exists (select 1 from public.arena_room_members where room_id = p_room and kicked_at is null and not ready)
    then raise exception 'arena_not_ready'; end if;
  select jsonb_agg(jsonb_build_object('studentId', student_id, 'name', display_name, 'slot', slot) order by slot)
    into lineup from public.arena_room_members where room_id = p_room and kicked_at is null;
  if coalesce(jsonb_array_length(lineup), 0) < 2 then raise exception 'arena_not_ready'; end if;
  insert into public.arena_matches (room_id, mode, difficulty, seconds, roster)
    values (p_room, room.mode, room.difficulty, room.seconds, lineup) returning id into active_match;
  update public.arena_rooms set status = 'playing' where id = p_room;
  update public.arena_room_members set ready = false where room_id = p_room;
  return active_match;
end;
$$;

create function public.arena_manage_v1(p_room uuid, p_owner text, p_action text, p_student uuid)
returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  room public.arena_rooms%rowtype;
  active_match uuid;
  removed_slot smallint;
begin
  select * into room from public.arena_rooms where id = p_room for update;
  if not found then raise exception 'arena_not_found'; end if;
  if room.owner_hash is distinct from p_owner then raise exception 'arena_forbidden'; end if;
  if p_action = 'close' then
    update public.arena_matches set status = 'cancelled', finished_at = now()
      where room_id = p_room and status = 'active' returning id into active_match;
    if active_match is null then
      select id into active_match from public.arena_matches
        where room_id = p_room and status = 'cancelled' order by created_at desc limit 1;
    end if;
    update public.arena_rooms set status = 'closed' where id = p_room;
  elsif p_action = 'kick' and room.status <> 'closed' then
    update public.arena_room_members set kicked_at = coalesce(kicked_at, now()), ready = false
      where room_id = p_room and student_id = p_student returning slot into removed_slot;
    if not found then raise exception 'arena_not_found'; end if;
    select id into active_match from public.arena_matches where room_id = p_room and status = 'active';
  else
    raise exception 'arena_not_waiting';
  end if;
  return jsonb_build_object('matchId', active_match, 'slot', removed_slot);
end;
$$;

create function public.arena_finalize_v1(p_match uuid, p_outcome text, p_scores jsonb)
returns text
language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  parent_id uuid;
  match_row public.arena_matches%rowtype;
  checked integer;
begin
  if p_outcome is null or p_outcome not in ('completed','cancelled') then raise exception 'arena_invalid_result'; end if;
  select room_id into parent_id from public.arena_matches where id = p_match;
  if not found then raise exception 'arena_not_found'; end if;
  perform 1 from public.arena_rooms where id = parent_id for update;
  select * into match_row from public.arena_matches where id = p_match for update;
  if match_row.status <> 'active' then return match_row.status; end if;
  if p_outcome = 'completed' then
    if jsonb_typeof(p_scores) is distinct from 'array' then raise exception 'arena_invalid_result'; end if;
    if jsonb_array_length(p_scores) <> jsonb_array_length(match_row.roster) then raise exception 'arena_invalid_result'; end if;
    select count(distinct s.slot) into checked
      from jsonb_to_recordset(p_scores) as s(slot int, score int, correct int, wrong int, "completedTasks" int, "longestTask" int)
      join jsonb_to_recordset(match_row.roster) as m(slot int) using (slot)
      where s.correct between 0 and 1000 and s.wrong between 0 and 1000
        and s.score between greatest(0, s.correct * 100 - s.wrong * 25) and s.correct * 100
        and s."completedTasks" between 0 and s.correct
        and s."longestTask" between 0 and 7
        and (
          (match_row.mode in ('word','attention') and s."completedTasks" = s.correct and s."longestTask" = 0)
          or (match_row.mode in ('memory','sequence') and
            ((s."completedTasks" = 0 and s."longestTask" = 0)
             or (s."completedTasks" > 0 and s."longestTask" =
               case match_row.mode when 'memory' then case match_row.difficulty when 'easy' then 3 when 'medium' then 5 else 7 end
                 else case match_row.difficulty when 'easy' then 3 when 'medium' then 4 else 6 end end
               and s."completedTasks" * s."longestTask" <= s.correct)))
        );
    if checked <> jsonb_array_length(match_row.roster) then raise exception 'arena_invalid_result'; end if;
    insert into public.arena_match_results (match_id, student_id, display_name, slot, score, correct, wrong, accuracy, completed_tasks, longest_task, rank)
      select p_match, m."studentId", m.name, r.slot, r.score, r.correct, r.wrong,
        coalesce(round(r.correct * 100.0 / nullif(r.correct + r.wrong, 0)), 0), r."completedTasks", r."longestTask", r.place
      from (
        select s.*, rank() over (order by s.score desc, s.wrong asc) as place
        from jsonb_to_recordset(p_scores) as s(slot int, score int, correct int, wrong int, "completedTasks" int, "longestTask" int)
      ) r
      join jsonb_to_recordset(match_row.roster) as m("studentId" uuid, name text, slot int) using (slot)
      join public.students on students.id = m."studentId";
  end if;
  update public.arena_matches set status = p_outcome, finished_at = now() where id = p_match;
  update public.arena_rooms set status = 'finished' where id = parent_id and status = 'playing';
  return p_outcome;
end;
$$;

revoke all on function public.arena_join_v1(text,uuid,text), public.arena_ready_v1(uuid,uuid,boolean),
  public.arena_start_v1(uuid,text), public.arena_manage_v1(uuid,text,text,uuid), public.arena_finalize_v1(uuid,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.arena_join_v1(text,uuid,text), public.arena_ready_v1(uuid,uuid,boolean),
  public.arena_start_v1(uuid,text), public.arena_manage_v1(uuid,text,text,uuid), public.arena_finalize_v1(uuid,text,jsonb)
  to service_role;
