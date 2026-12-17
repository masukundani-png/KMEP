-- KME Projects: shared Supabase project tables. Run 0001_profiles.sql first. Safe to run more than once.
-- Same permission model as the original app: project roles owner / admin / member / viewer.
--   viewer      : read
--   member      : add and move tasks, sprints, subtasks, comments; edit own tasks fully
--   admin       : everything in the project except deleting it; manage members and invites
--   owner       : all of the above and delete the project
-- Everyone must also be a signed-in staff member (a row in public.profiles).

create table if not exists public.pm_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  key text not null check (key ~ '^[A-Z0-9]{2,8}$'),
  description text check (length(description) <= 1000),
  owner_id uuid not null references public.profiles (id),
  status text not null default 'active' check (status in ('active', 'archived')),
  target_date date,
  task_counter int not null default 0 check (task_counter >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pm_members (
  project_id uuid not null references public.pm_projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  invite_id uuid,
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create unique index if not exists pm_one_owner on public.pm_members (project_id) where role = 'owner';

create table if not exists public.pm_invites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.pm_projects (id) on delete cascade,
  role text not null check (role in ('admin', 'member', 'viewer')),
  created_by uuid not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.pm_sprints (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.pm_projects (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  goal text check (length(goal) <= 500),
  status text not null default 'planned' check (status in ('planned', 'active', 'completed')),
  start_date date not null,
  end_date date not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.pm_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.pm_projects (id) on delete cascade,
  issue_key text not null default '',
  title text not null check (length(trim(title)) between 1 and 180),
  description text check (length(description) <= 5000),
  status text not null default 'todo' check (status in ('backlog', 'todo', 'in_progress', 'in_review', 'done')),
  priority text not null default 'medium' check (priority in ('urgent', 'high', 'medium', 'low')),
  assignee_id uuid references public.profiles (id) on delete set null,
  sprint_id uuid references public.pm_sprints (id) on delete set null,
  points int not null default 1 check (points between 0 and 100),
  start_date date,
  due_date date,
  labels text[] not null default '{}' check (cardinality(labels) <= 6),
  sort_order double precision not null default 0,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pm_tasks_project on public.pm_tasks (project_id);
create index if not exists pm_tasks_assignee on public.pm_tasks (assignee_id);

create table if not exists public.pm_subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.pm_tasks (id) on delete cascade,
  project_id uuid not null references public.pm_projects (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  completed boolean not null default false,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pm_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.pm_tasks (id) on delete cascade,
  project_id uuid not null references public.pm_projects (id) on delete cascade,
  author_id uuid not null,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- ---------- who is in a project ----------
create or replace function public.pm_role(p uuid) returns text
language sql stable security definer set search_path = public as
$$ select role from public.pm_members where project_id = p and user_id = auth.uid() $$;
create or replace function public.pm_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.pm_role(p) is not null $$;
create or replace function public.pm_admin(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(public.pm_role(p) in ('owner', 'admin'), false) $$;
create or replace function public.pm_contrib(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(public.pm_role(p) in ('owner', 'admin', 'member'), false) $$;

-- ---------- guards ----------
create or replace function public.pm_project_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  if tg_op = 'INSERT' then
    new.owner_id := auth.uid(); new.task_counter := 0; new.created_at := now(); new.updated_at := now();
    new.name := trim(new.name);
    return new;
  end if;
  new.id := old.id; new.key := old.key; new.owner_id := old.owner_id; new.created_at := old.created_at; new.updated_at := now();
  if coalesce(current_setting('kme.pm_internal', true), '') <> '1' then new.task_counter := old.task_counter; end if;
  return new;
end
$$;
drop trigger if exists pm_project_guard on public.pm_projects;
create trigger pm_project_guard before insert or update on public.pm_projects
  for each row execute function public.pm_project_guard();

create or replace function public.pm_project_owner_member() returns trigger
language plpgsql security definer set search_path = public as
$$ begin insert into public.pm_members (project_id, user_id, role) values (new.id, new.owner_id, 'owner'); return new; end $$;
drop trigger if exists pm_project_owner_member on public.pm_projects;
create trigger pm_project_owner_member after insert on public.pm_projects
  for each row execute function public.pm_project_owner_member();

create or replace function public.pm_member_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  new.project_id := old.project_id; new.user_id := old.user_id; new.joined_at := old.joined_at; new.invite_id := old.invite_id;
  if old.role = 'owner' then raise exception 'The owner''s role cannot change.'; end if;
  if new.role = 'owner' then raise exception 'A project has one owner.'; end if;
  return new;
end
$$;
drop trigger if exists pm_member_guard on public.pm_members;
create trigger pm_member_guard before update on public.pm_members
  for each row execute function public.pm_member_guard();

create or replace function public.pm_invite_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid(); new.created_at := now(); new.active := true; return new; end if;
  new.id := old.id; new.project_id := old.project_id; new.created_by := old.created_by; new.created_at := old.created_at;
  return new;
end
$$;
drop trigger if exists pm_invite_guard on public.pm_invites;
create trigger pm_invite_guard before insert or update on public.pm_invites
  for each row execute function public.pm_invite_guard();

create or replace function public.pm_sprint_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid(); new.created_at := now(); new.updated_at := now(); return new; end if;
  new.id := old.id; new.project_id := old.project_id; new.created_by := old.created_by; new.created_at := old.created_at; new.updated_at := now();
  if old.status = 'completed' and not public.pm_admin(old.project_id) then raise exception 'Only an admin can change a completed sprint.'; end if;
  return new;
end
$$;
drop trigger if exists pm_sprint_guard on public.pm_sprints;
create trigger pm_sprint_guard before insert or update on public.pm_sprints
  for each row execute function public.pm_sprint_guard();

create or replace function public.pm_task_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
declare k text; n int;
begin
  if new.assignee_id is not null and not exists (select 1 from public.pm_members where project_id = new.project_id and user_id = new.assignee_id) then
    raise exception 'The assignee must be a member of the project.';
  end if;
  if new.sprint_id is not null and not exists (select 1 from public.pm_sprints where id = new.sprint_id and project_id = new.project_id) then
    raise exception 'That sprint belongs to another project.';
  end if;
  if exists (select 1 from unnest(new.labels) l where length(l) < 1 or length(l) > 32) then raise exception 'Labels must be 1 to 32 characters.'; end if;
  if tg_op = 'INSERT' then
    -- The key number is handed out by the database so two people can never get the same one.
    perform set_config('kme.pm_internal', '1', true);
    update public.pm_projects set task_counter = task_counter + 1 where id = new.project_id returning key, task_counter into k, n;
    perform set_config('kme.pm_internal', '', true);
    if k is null then raise exception 'Project does not exist.'; end if;
    new.issue_key := k || '-' || n;
    new.created_by := auth.uid(); new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  new.id := old.id; new.project_id := old.project_id; new.issue_key := old.issue_key; new.created_by := old.created_by; new.created_at := old.created_at; new.updated_at := now();
  -- Other contributors may move and plan a task but not rewrite what the author wrote.
  if not public.pm_admin(old.project_id) and old.created_by <> auth.uid() then
    if new.title is distinct from old.title or new.description is distinct from old.description then
      raise exception 'Only the author or an admin can edit the title and description.';
    end if;
  end if;
  return new;
end
$$;
drop trigger if exists pm_task_guard on public.pm_tasks;
create trigger pm_task_guard before insert or update on public.pm_tasks
  for each row execute function public.pm_task_guard();

create or replace function public.pm_sub_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  if not exists (select 1 from public.pm_tasks where id = new.task_id and project_id = new.project_id) then raise exception 'That task is in another project.'; end if;
  if tg_op = 'INSERT' then new.created_by := auth.uid(); new.created_at := now(); new.updated_at := now(); return new; end if;
  new.id := old.id; new.task_id := old.task_id; new.project_id := old.project_id; new.created_by := old.created_by; new.created_at := old.created_at; new.updated_at := now();
  return new;
end
$$;
drop trigger if exists pm_sub_guard on public.pm_subtasks;
create trigger pm_sub_guard before insert or update on public.pm_subtasks
  for each row execute function public.pm_sub_guard();

create or replace function public.pm_comment_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  if not exists (select 1 from public.pm_tasks where id = new.task_id and project_id = new.project_id) then raise exception 'That task is in another project.'; end if;
  new.author_id := auth.uid(); new.created_at := now();
  return new;
end
$$;
drop trigger if exists pm_comment_guard on public.pm_comments;
create trigger pm_comment_guard before insert on public.pm_comments
  for each row execute function public.pm_comment_guard();

-- Joining with an invite code (projectId:inviteId). The invite decides the role; the browser never chooses it.
create or replace function public.pm_join(p_project uuid, p_invite uuid) returns uuid
language plpgsql security definer set search_path = public as
$$
declare inv public.pm_invites;
begin
  if not public.is_staff() then raise exception 'Sign in first.'; end if;
  select * into inv from public.pm_invites where id = p_invite and project_id = p_project;
  if not found then raise exception 'Invite code was not found.'; end if;
  if not inv.active then raise exception 'This invite link has been deactivated.'; end if;
  insert into public.pm_members (project_id, user_id, role, invite_id) values (p_project, auth.uid(), inv.role, inv.id)
  on conflict (project_id, user_id) do nothing;
  return p_project;
end
$$;
revoke all on function public.pm_join(uuid, uuid) from public, anon;
grant execute on function public.pm_join(uuid, uuid) to authenticated;

-- ---------- access ----------
alter table public.pm_projects enable row level security;
alter table public.pm_members enable row level security;
alter table public.pm_invites enable row level security;
alter table public.pm_sprints enable row level security;
alter table public.pm_tasks enable row level security;
alter table public.pm_subtasks enable row level security;
alter table public.pm_comments enable row level security;

do $$
declare t text;
begin
  foreach t in array array['pm_projects','pm_sprints','pm_tasks','pm_subtasks','pm_comments'] loop
    execute format('drop policy if exists "members read" on public.%I', t);
  end loop;
end $$;
create policy "members read" on public.pm_projects for select to authenticated using (public.pm_member(id));
create policy "members read" on public.pm_sprints for select to authenticated using (public.pm_member(project_id));
create policy "members read" on public.pm_tasks for select to authenticated using (public.pm_member(project_id));
create policy "members read" on public.pm_subtasks for select to authenticated using (public.pm_member(project_id));
create policy "members read" on public.pm_comments for select to authenticated using (public.pm_member(project_id));

drop policy if exists "members read members" on public.pm_members;
create policy "members read members" on public.pm_members for select to authenticated using (public.pm_member(project_id));
drop policy if exists "admins read invites" on public.pm_invites;
create policy "admins read invites" on public.pm_invites for select to authenticated using (public.pm_admin(project_id));

drop policy if exists "staff create project" on public.pm_projects;
create policy "staff create project" on public.pm_projects for insert to authenticated with check (public.is_staff());
drop policy if exists "admins edit project" on public.pm_projects;
create policy "admins edit project" on public.pm_projects for update to authenticated using (public.pm_admin(id)) with check (public.pm_admin(id));
drop policy if exists "owner deletes project" on public.pm_projects;
create policy "owner deletes project" on public.pm_projects for delete to authenticated using (public.pm_role(id) = 'owner');

drop policy if exists "admins change roles" on public.pm_members;
create policy "admins change roles" on public.pm_members for update to authenticated using (public.pm_admin(project_id) and role <> 'owner') with check (public.pm_admin(project_id));
drop policy if exists "admins remove or leave" on public.pm_members;
create policy "admins remove or leave" on public.pm_members for delete to authenticated
  using (role <> 'owner' and (public.pm_admin(project_id) or user_id = auth.uid()));

drop policy if exists "admins manage invites" on public.pm_invites;
create policy "admins manage invites" on public.pm_invites for all to authenticated using (public.pm_admin(project_id)) with check (public.pm_admin(project_id));

drop policy if exists "contributors add sprints" on public.pm_sprints;
create policy "contributors add sprints" on public.pm_sprints for insert to authenticated with check (public.pm_contrib(project_id));
drop policy if exists "contributors edit sprints" on public.pm_sprints;
create policy "contributors edit sprints" on public.pm_sprints for update to authenticated using (public.pm_contrib(project_id)) with check (public.pm_contrib(project_id));
drop policy if exists "admins delete sprints" on public.pm_sprints;
create policy "admins delete sprints" on public.pm_sprints for delete to authenticated using (public.pm_admin(project_id));

drop policy if exists "contributors add tasks" on public.pm_tasks;
create policy "contributors add tasks" on public.pm_tasks for insert to authenticated with check (public.pm_contrib(project_id));
drop policy if exists "contributors edit tasks" on public.pm_tasks;
create policy "contributors edit tasks" on public.pm_tasks for update to authenticated using (public.pm_contrib(project_id)) with check (public.pm_contrib(project_id));
drop policy if exists "author or admin deletes tasks" on public.pm_tasks;
create policy "author or admin deletes tasks" on public.pm_tasks for delete to authenticated
  using (public.pm_admin(project_id) or (public.pm_contrib(project_id) and created_by = auth.uid()));

drop policy if exists "contributors add subtasks" on public.pm_subtasks;
create policy "contributors add subtasks" on public.pm_subtasks for insert to authenticated with check (public.pm_contrib(project_id));
drop policy if exists "contributors edit subtasks" on public.pm_subtasks;
create policy "contributors edit subtasks" on public.pm_subtasks for update to authenticated using (public.pm_contrib(project_id)) with check (public.pm_contrib(project_id));
drop policy if exists "contributors delete subtasks" on public.pm_subtasks;
create policy "contributors delete subtasks" on public.pm_subtasks for delete to authenticated using (public.pm_contrib(project_id));

drop policy if exists "contributors comment" on public.pm_comments;
create policy "contributors comment" on public.pm_comments for insert to authenticated with check (public.pm_contrib(project_id));
drop policy if exists "author or admin deletes comments" on public.pm_comments;
create policy "author or admin deletes comments" on public.pm_comments for delete to authenticated
  using (public.pm_admin(project_id) or author_id = auth.uid());

grant select, insert, update, delete on public.pm_projects, public.pm_members, public.pm_invites, public.pm_sprints, public.pm_tasks, public.pm_subtasks, public.pm_comments to authenticated;
revoke insert on public.pm_members from authenticated;   -- members are added only by the project trigger and pm_join()
revoke update on public.pm_comments from authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.pm_projects, public.pm_members, public.pm_sprints, public.pm_tasks, public.pm_subtasks, public.pm_comments;
  exception when others then null; end;
end $$;
