create table if not exists public.bilgi_karting_games (
  room_id uuid primary key references public.game_rooms(id) on delete cascade,
  phase text not null default 'race' check (phase in ('race', 'results', 'closed')),
  questions jsonb not null,
  question_index integer not null default 0 check (question_index between 0 and 9),
  question_started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bilgi_karting_questions_array_check check (case when jsonb_typeof(questions) = 'array' then jsonb_array_length(questions) = 10 else false end)
);

create table if not exists public.bilgi_karting_answers (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  player_id uuid not null references public.game_room_players(id) on delete cascade,
  question_index integer not null check (question_index between 0 and 9),
  selected integer check (selected is null or selected between 0 and 3),
  correct boolean not null default false,
  points integer not null default 0 check (points between 0 and 130),
  speed_bonus integer not null default 0 check (speed_bonus between 0 and 30),
  elapsed_ms integer not null check (elapsed_ms between 0 and 15000),
  timed_out boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (room_id, player_id, question_index),
  constraint bilgi_karting_timeout_answer_check check (not timed_out or (selected is null and not correct and points = 0 and speed_bonus = 0))
);

create index if not exists bilgi_karting_answers_player_idx
  on public.bilgi_karting_answers (room_id, player_id, question_index);

alter table public.bilgi_karting_games enable row level security;
alter table public.bilgi_karting_games force row level security;
alter table public.bilgi_karting_answers enable row level security;
alter table public.bilgi_karting_answers force row level security;
revoke all on public.bilgi_karting_games, public.bilgi_karting_answers from public, anon, authenticated;
grant all on public.bilgi_karting_games, public.bilgi_karting_answers to service_role;

create or replace function public.sync_bilgi_karting_terminal_room_status()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.game_type = 'bilgi_karting' and new.status = 'closed' then
    update public.bilgi_karting_games
    set phase = 'closed', finished_at = coalesce(finished_at, now()), updated_at = now()
    where room_id = new.id and phase <> 'closed';
  elsif new.game_type = 'bilgi_karting' and new.status = 'finished' then
    update public.bilgi_karting_games
    set phase = 'results', finished_at = coalesce(finished_at, now()), updated_at = now()
    where room_id = new.id and phase not in ('results', 'closed');
  end if;
  return new;
end;
$$;

revoke all on function public.sync_bilgi_karting_terminal_room_status() from public, anon, authenticated;
drop trigger if exists sync_bilgi_karting_terminal_room_status on public.game_rooms;
create trigger sync_bilgi_karting_terminal_room_status
after update of status on public.game_rooms
for each row execute function public.sync_bilgi_karting_terminal_room_status();

create or replace function public.start_bilgi_karting_game_v1(
  p_room_id uuid,
  p_host_session_hash text,
  p_questions jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_room public.game_rooms%rowtype;
  v_player_count integer;
  v_all_ready boolean;
  v_question jsonb;
begin
  select * into v_room from public.game_rooms where id = p_room_id for update;
  if not found then raise exception 'room_not_found' using errcode = 'P0001'; end if;
  if v_room.host_session_hash <> trim(coalesce(p_host_session_hash, '')) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_room.game_type is distinct from 'bilgi_karting' then raise exception 'wrong_game_type' using errcode = 'P0001'; end if;
  if v_room.expires_at <= now() then raise exception 'room_expired' using errcode = 'P0001'; end if;
  if v_room.status <> 'waiting' then raise exception 'room_not_waiting' using errcode = 'P0001'; end if;
  if p_questions is null or jsonb_typeof(p_questions) is distinct from 'array' then raise exception 'invalid_question_set' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_questions) <> 10 then raise exception 'invalid_question_set' using errcode = 'P0001'; end if;
  for v_question in select value from jsonb_array_elements(p_questions) as item(value) loop
    if jsonb_typeof(v_question->'options') is distinct from 'array' then
      raise exception 'invalid_question_set' using errcode = 'P0001';
    end if;
    if jsonb_array_length(v_question->'options') <> 4
      or coalesce(v_question->>'answer', '') !~ '^[0-3]$' then
      raise exception 'invalid_question_set' using errcode = 'P0001';
    end if;
  end loop;

  select count(*)::integer, coalesce(bool_and(is_ready), false)
  into v_player_count, v_all_ready
  from public.game_room_players
  where room_id = p_room_id and member_status = 'active';
  if v_player_count < 2 then raise exception 'not_enough_players' using errcode = 'P0001'; end if;
  if v_player_count > 6 or v_player_count > v_room.max_players then raise exception 'too_many_players' using errcode = 'P0001'; end if;
  if not v_all_ready then raise exception 'players_not_ready' using errcode = 'P0001'; end if;

  insert into public.bilgi_karting_games (room_id, phase, questions, question_index, question_started_at)
  values (p_room_id, 'race', p_questions, 0, now());
  update public.game_rooms set status = 'playing', started_at = coalesce(started_at, now()) where id = p_room_id;
  return jsonb_build_object('started', true, 'phase', 'race', 'question_index', 0);
end;
$$;

create or replace function public.submit_bilgi_karting_answer_v1(
  p_room_id uuid,
  p_student_id uuid,
  p_question_index integer,
  p_selected integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_room public.game_rooms%rowtype;
  v_game public.bilgi_karting_games%rowtype;
  v_question jsonb;
  v_elapsed_ms integer;
  v_correct boolean;
  v_bonus integer;
  v_points integer;
  v_answer_id uuid;
begin
  select * into v_room from public.game_rooms where id = p_room_id for update;
  if not found then raise exception 'room_not_found' using errcode = 'P0001'; end if;
  if v_room.game_type is distinct from 'bilgi_karting' or v_room.status <> 'playing' then raise exception 'room_not_playing' using errcode = 'P0001'; end if;
  select * into v_game from public.bilgi_karting_games where room_id = p_room_id for update;
  if not found then raise exception 'game_not_found' using errcode = 'P0001'; end if;
  if v_game.phase <> 'race' or p_question_index <> v_game.question_index or now() >= v_game.question_started_at + interval '15 seconds' then
    raise exception 'question_not_active' using errcode = 'P0001';
  end if;
  if p_selected is null or p_selected not between 0 and 3 then raise exception 'invalid_answer' using errcode = 'P0001'; end if;
  select id into v_answer_id
  from public.game_room_players
  where room_id = p_room_id and student_id = p_student_id and member_status = 'active';
  if not found then raise exception 'player_not_in_room' using errcode = 'P0001'; end if;
  if exists (select 1 from public.bilgi_karting_answers where room_id = p_room_id and player_id = v_answer_id and question_index = v_game.question_index) then
    raise exception 'answer_already_submitted' using errcode = 'P0001';
  end if;

  v_question := v_game.questions -> v_game.question_index;
  v_elapsed_ms := greatest(0, least(15000, floor(extract(epoch from (clock_timestamp() - v_game.question_started_at)) * 1000)::integer));
  v_correct := p_selected = (v_question->>'answer')::integer;
  v_bonus := case when v_correct then least(30, greatest(0, round(((15 - least(15, v_elapsed_ms / 1000.0)) / 15.0) * 30)::integer)) else 0 end;
  v_points := case when v_correct then 100 + v_bonus else 0 end;

  insert into public.bilgi_karting_answers (room_id, player_id, question_index, selected, correct, points, speed_bonus, elapsed_ms, timed_out)
  values (p_room_id, v_answer_id, v_game.question_index, p_selected, v_correct, v_points, v_bonus, v_elapsed_ms, false);

  if not exists (
    select 1
    from public.game_room_players active_player
    where active_player.room_id = p_room_id and active_player.member_status = 'active'
      and not exists (
        select 1 from public.bilgi_karting_answers answer_row
        where answer_row.room_id = p_room_id and answer_row.player_id = active_player.id and answer_row.question_index = v_game.question_index
      )
  ) then
    if v_game.question_index >= jsonb_array_length(v_game.questions) - 1 then
      update public.bilgi_karting_games set phase = 'results', finished_at = now(), updated_at = now() where room_id = p_room_id;
      update public.game_rooms set status = 'finished' where id = p_room_id;
    else
      update public.bilgi_karting_games
      set question_index = question_index + 1, question_started_at = now(), updated_at = now()
      where room_id = p_room_id;
    end if;
  end if;

  return jsonb_build_object('correct', v_correct, 'points', v_points, 'speed_bonus', v_bonus, 'elapsed_ms', v_elapsed_ms);
end;
$$;

create or replace function public.tick_bilgi_karting_game_v1(
  p_room_id uuid,
  p_student_id uuid default null,
  p_host_session_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_room public.game_rooms%rowtype;
  v_game public.bilgi_karting_games%rowtype;
  v_active_count integer;
begin
  select * into v_room from public.game_rooms where id = p_room_id for update;
  if not found then raise exception 'room_not_found' using errcode = 'P0001'; end if;
  if v_room.game_type is distinct from 'bilgi_karting' then raise exception 'wrong_game_type' using errcode = 'P0001'; end if;
  if p_host_session_hash is not null then
    if v_room.host_session_hash <> trim(p_host_session_hash) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  elsif p_student_id is not null then
    if not exists (select 1 from public.game_room_players where room_id = p_room_id and student_id = p_student_id and member_status = 'active') then
      raise exception 'player_not_in_room' using errcode = 'P0001';
    end if;
  else
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  select * into v_game from public.bilgi_karting_games where room_id = p_room_id for update;
  if not found then raise exception 'game_not_found' using errcode = 'P0001'; end if;
  if v_game.phase <> 'race' or v_room.status <> 'playing' then return jsonb_build_object('changed', false, 'phase', v_game.phase); end if;
  if clock_timestamp() < v_game.question_started_at + interval '15 seconds' then return jsonb_build_object('changed', false, 'phase', v_game.phase); end if;

  select count(*)::integer into v_active_count from public.game_room_players where room_id = p_room_id and member_status = 'active';
  if v_active_count < 2 then
    update public.bilgi_karting_games set phase = 'results', finished_at = now(), updated_at = now() where room_id = p_room_id;
    update public.game_rooms set status = 'finished' where id = p_room_id;
    return jsonb_build_object('changed', true, 'phase', 'results');
  end if;

  insert into public.bilgi_karting_answers (room_id, player_id, question_index, selected, correct, points, speed_bonus, elapsed_ms, timed_out)
  select p_room_id, active_player.id, v_game.question_index, null, false, 0, 0, 15000, true
  from public.game_room_players active_player
  where active_player.room_id = p_room_id and active_player.member_status = 'active'
    and not exists (
      select 1 from public.bilgi_karting_answers answer_row
      where answer_row.room_id = p_room_id and answer_row.player_id = active_player.id and answer_row.question_index = v_game.question_index
    )
  on conflict (room_id, player_id, question_index) do nothing;

  if v_game.question_index >= jsonb_array_length(v_game.questions) - 1 then
    update public.bilgi_karting_games set phase = 'results', finished_at = now(), updated_at = now() where room_id = p_room_id;
    update public.game_rooms set status = 'finished' where id = p_room_id;
    return jsonb_build_object('changed', true, 'phase', 'results');
  end if;
  update public.bilgi_karting_games
  set question_index = question_index + 1, question_started_at = now(), updated_at = now()
  where room_id = p_room_id;
  return jsonb_build_object('changed', true, 'phase', 'race');
end;
$$;

revoke all on function public.start_bilgi_karting_game_v1(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.submit_bilgi_karting_answer_v1(uuid, uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.tick_bilgi_karting_game_v1(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.start_bilgi_karting_game_v1(uuid, text, jsonb) to service_role;
grant execute on function public.submit_bilgi_karting_answer_v1(uuid, uuid, integer, integer) to service_role;
grant execute on function public.tick_bilgi_karting_game_v1(uuid, uuid, text) to service_role;
