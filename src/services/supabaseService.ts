/**
 * Live implementation of the pmService API, on the shared Supabase project (tables in supabase/migrations/0002_projects.sql).
 * Same function names and shapes as firestoreService/demoService, so the screens do not change.
 * The database enforces roles and numbering; this file only asks, and turns a refusal into an Error the screens already show.
 */
import type { Timestamp } from 'firebase/firestore';
import { supabase } from '../lib/supabase';
import {
  SCHEMA_LIMITS,
  type MemberRole,
  type Project,
  type ProjectInvite,
  type ProjectMember,
  type ProjectStatus,
  type Sprint,
  type SprintStatus,
  type Subtask,
  type Task,
  type TaskComment,
  type TaskPriority,
  type TaskStatus,
  type UserPrivateInfo,
  type UserProfile,
  type UserProjectRef,
} from '../types/pm';

type Unsub = () => void;
type Row = Record<string, unknown>;

// ---------- the slice of the Supabase client used here (so tests can fake it) ----------
export interface Query extends PromiseLike<{ data: unknown; error: { message: string } | null }> {
  select(cols?: string): Query;
  order(col: string, o?: { ascending: boolean }): Query;
  eq(col: string, v: string): Query;
  in(col: string, v: string[]): Query;
  insert(rows: object | object[]): Query;
  update(row: object): Query;
  delete(): Query;
  maybeSingle(): Query;
}
export interface Client {
  from(table: string): Query;
  rpc(fn: string, args: object): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
let client: Client | null = supabase as unknown as Client | null;
/** Tests swap in a fake client. */
export const setClientForTest = (c: Client | null) => { client = c; };
const db = (): Client => {
  if (!client) throw new Error('Live mode is not configured.');
  return client;
};

// ---------- small helpers ----------
const newId = () => crypto.randomUUID();
const clamp = (v: string | undefined, max: number) => (v ?? '').trim().slice(0, max);
const opt = (v: string | undefined, max: number) => { const t = clamp(v, max); return t.length ? t : null; };
const ts = (iso: unknown): Timestamp | undefined =>
  typeof iso === 'string' ? ({ toDate: () => new Date(iso), toMillis: () => Date.parse(iso) } as unknown as Timestamp) : undefined;
const str = (v: unknown) => (v == null ? undefined : String(v));

async function rows(q: Query): Promise<Row[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}
async function one(q: Query): Promise<Row | null> {
  const { data, error } = await q.maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Row | null) ?? null;
}
/** Sends a change and returns once the database has accepted it. A change that matches nothing means the database refused it by permission. */
async function change(q: Query, what = 'make that change'): Promise<void> {
  const { data, error } = await q.select('id');
  if (error) throw new Error(error.message);
  if (Array.isArray(data) && data.length === 0) throw new Error(`You do not have permission to ${what}.`);
  notify();
}
async function send(q: Query): Promise<void> {
  const { error } = await q;
  if (error) throw new Error(error.message);
  notify();
}

// ---------- names (shared profiles table) ----------
let names = new Map<string, string>();
let namesAt = 0;
async function loadNames(): Promise<Map<string, string>> {
  if (Date.now() - namesAt < 30_000 && names.size) return names;
  const next = new Map<string, string>();
  for (const r of await rows(db().from('profiles').select('id,name'))) next.set(String(r.id), String(r.name));
  names = next; namesAt = Date.now();
  return names;
}
const nameOf = (m: Map<string, string>, id: unknown) => (id == null ? undefined : m.get(String(id)));

// ---------- mapping (exported for tests) ----------
export function mapProject(r: Row): Project {
  return {
    id: String(r.id), name: String(r.name), key: String(r.key), description: str(r.description), ownerId: String(r.owner_id),
    status: r.status as ProjectStatus, targetDate: str(r.target_date), taskCounter: Number(r.task_counter), createdAt: ts(r.created_at), updatedAt: ts(r.updated_at),
  };
}
export function mapSprint(r: Row): Sprint {
  return {
    id: String(r.id), projectId: String(r.project_id), name: String(r.name), goal: str(r.goal), status: r.status as SprintStatus,
    startDate: String(r.start_date), endDate: String(r.end_date), createdBy: String(r.created_by), createdAt: ts(r.created_at), updatedAt: ts(r.updated_at),
  };
}
export function mapTask(r: Row, m: Map<string, string>): Task {
  return {
    id: String(r.id), projectId: String(r.project_id), issueKey: String(r.issue_key), title: String(r.title), description: str(r.description),
    status: r.status as TaskStatus, priority: r.priority as TaskPriority, assigneeId: str(r.assignee_id), assigneeName: nameOf(m, r.assignee_id),
    sprintId: str(r.sprint_id), points: Number(r.points), startDate: str(r.start_date), dueDate: str(r.due_date),
    labels: Array.isArray(r.labels) ? (r.labels as string[]) : [], order: Number(r.sort_order), createdBy: String(r.created_by), createdAt: ts(r.created_at), updatedAt: ts(r.updated_at),
  };
}
export function mapMember(r: Row, m: Map<string, string>): ProjectMember {
  return { uid: String(r.user_id), projectId: String(r.project_id), role: r.role as MemberRole, displayName: nameOf(m, r.user_id) ?? 'Member', inviteId: str(r.invite_id), joinedAt: ts(r.joined_at) };
}

/** Invite codes look like `projectId:inviteId` (both UUIDs). */
export function parseInviteCode(code: string): { projectId: string; inviteId: string } {
  const [projectId, inviteId, extra] = code.trim().split(':');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (extra !== undefined || !projectId || !inviteId || !uuid.test(projectId) || !uuid.test(inviteId)) throw new Error('Invite code must follow the format projectId:inviteId.');
  return { projectId, inviteId };
}

type TaskInput = {
  title?: string; description?: string; status?: TaskStatus; priority?: TaskPriority; assigneeId?: string; assigneeName?: string;
  sprintId?: string; points?: number; startDate?: string; dueDate?: string; labels?: string[]; order?: number;
};
/** Maps a task patch to columns. An empty string clears an optional field. assigneeName is derived, never stored. */
export function taskPatch(p: TaskInput): Row {
  const out: Row = {};
  if (p.title !== undefined) out.title = clamp(p.title, SCHEMA_LIMITS.TASK_TITLE_MAX) || 'Untitled Task';
  if (p.description !== undefined) out.description = opt(p.description, SCHEMA_LIMITS.TASK_DESC_MAX);
  if (p.status !== undefined) out.status = p.status;
  if (p.priority !== undefined) out.priority = p.priority;
  if (p.assigneeId !== undefined) out.assignee_id = p.assigneeId || null;
  if (p.sprintId !== undefined) out.sprint_id = p.sprintId || null;
  if (p.points !== undefined) out.points = Math.max(0, Math.min(SCHEMA_LIMITS.TASK_POINTS_MAX, Math.round(p.points)));
  if (p.startDate !== undefined) out.start_date = p.startDate || null;
  if (p.dueDate !== undefined) out.due_date = p.dueDate || null;
  if (p.labels !== undefined) out.labels = p.labels.map((l) => l.trim().slice(0, SCHEMA_LIMITS.TASK_LABEL_MAX)).filter(Boolean).slice(0, SCHEMA_LIMITS.TASK_LABELS_MAX);
  if (p.order !== undefined) out.sort_order = p.order;
  return out;
}

// ---------- change notification: refetch after our own writes, on a timer, and on realtime events ----------
const refreshers = new Set<() => void>();
function notify() { refreshers.forEach((f) => f()); }

function watch<T>(tables: string[], load: () => Promise<T>, onData: (v: T) => void): Unsub {
  let alive = true;
  let pending: ReturnType<typeof setTimeout> | undefined;
  const run = async () => {
    try { const v = await load(); if (alive) onData(v); } catch (e) { console.error('Live data error:', (e as Error).message); }
  };
  const soon = () => { if (pending) clearTimeout(pending); pending = setTimeout(() => void run(), 400); };
  refreshers.add(soon);
  void run();
  const poll = setInterval(() => void run(), 15_000);
  // Realtime is a bonus: if it is not available the timer above still keeps the screen current.
  const sb = supabase as unknown as { channel?: (n: string) => any; removeChannel?: (c: unknown) => void } | null;
  let channel: any;
  try {
    if (sb?.channel) {
      channel = sb.channel(`pm-${newId()}`);
      for (const t of tables) channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, soon);
      channel.subscribe();
    }
  } catch { channel = undefined; }
  return () => {
    alive = false;
    clearInterval(poll);
    if (pending) clearTimeout(pending);
    refreshers.delete(soon);
    try { if (channel && sb?.removeChannel) sb.removeChannel(channel); } catch { /* ignore */ }
  };
}

// ---------- account ----------
export async function syncUserAccount(): Promise<UserPrivateInfo | null> { return null; } // the shared profile already exists
export async function updateUserProfileTitle(): Promise<void> { /* names are managed by the Owner in the shared profiles table */ }
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const m = await loadNames();
  return { uid, displayName: m.get(uid) ?? 'Member' };
}

// ---------- projects ----------
export function subscribeUserProjectRefs(uid: string, onData: (r: UserProjectRef[]) => void): Unsub {
  return watch(['pm_members', 'pm_projects'], async () => {
    const list = await rows(db().from('pm_members').select('role,joined_at,pm_projects(id,name,key,status)').eq('user_id', uid).order('joined_at', { ascending: false }));
    return list.flatMap((r): UserProjectRef[] => {
      const p = (Array.isArray(r.pm_projects) ? r.pm_projects[0] : r.pm_projects) as Row | null;
      return p ? [{ projectId: String(p.id), name: String(p.name), key: String(p.key), role: r.role as MemberRole, status: p.status as ProjectStatus, addedAt: ts(r.joined_at) }] : [];
    });
  }, onData);
}
export async function fetchProjectById(projectId: string): Promise<Project | null> {
  const r = await one(db().from('pm_projects').select('*').eq('id', projectId));
  return r ? mapProject(r) : null;
}
export function subscribeProject(projectId: string, onData: (p: Project | null) => void): Unsub {
  return watch(['pm_projects'], () => fetchProjectById(projectId), onData);
}
export async function createProject(
  uid: string, _displayName: string, _photoURL: string | undefined,
  input: { name: string; key: string; description?: string; targetDate?: string },
): Promise<string> {
  const id = newId(); // chosen here so the row can be created without reading it back before the owner membership exists
  await send(db().from('pm_projects').insert({
    id, name: clamp(input.name, SCHEMA_LIMITS.PROJECT_NAME_MAX), key: input.key.trim().toUpperCase(),
    description: opt(input.description, SCHEMA_LIMITS.PROJECT_DESC_MAX), target_date: input.targetDate || null,
  }));
  return id;
}
export async function updateProjectDetails(
  projectId: string, _uid: string,
  patch: { name?: string; description?: string; status?: ProjectStatus; targetDate?: string },
): Promise<void> {
  const row: Row = {};
  if (patch.name !== undefined) row.name = clamp(patch.name, SCHEMA_LIMITS.PROJECT_NAME_MAX);
  if (patch.description !== undefined) row.description = opt(patch.description, SCHEMA_LIMITS.PROJECT_DESC_MAX);
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.targetDate !== undefined) row.target_date = patch.targetDate || null;
  if (Object.keys(row).length) await change(db().from('pm_projects').update(row).eq('id', projectId), 'change this project');
}
export async function deleteProject(projectId: string): Promise<void> {
  await change(db().from('pm_projects').delete().eq('id', projectId), 'delete this project');
}
export async function removeStaleProjectRef(): Promise<void> { /* the list is built from memberships, nothing to clean up */ }

// ---------- members and invites ----------
export function subscribeProjectMembers(projectId: string, onData: (m: ProjectMember[]) => void): Unsub {
  return watch(['pm_members'], async () => {
    const [list, m] = await Promise.all([rows(db().from('pm_members').select('*').eq('project_id', projectId)), loadNames()]);
    return list.map((r) => mapMember(r, m));
  }, onData);
}
export async function updateMemberRole(projectId: string, memberId: string, role: Exclude<MemberRole, 'owner'>): Promise<void> {
  await change(db().from('pm_members').update({ role }).eq('project_id', projectId).eq('user_id', memberId), 'change that role');
}
export async function removeProjectMember(projectId: string, memberId: string): Promise<void> {
  await change(db().from('pm_members').delete().eq('project_id', projectId).eq('user_id', memberId), 'remove that member');
}
export function subscribeProjectInvites(projectId: string, onData: (i: ProjectInvite[]) => void): Unsub {
  return watch(['pm_invites'], async () => {
    const list = await rows(db().from('pm_invites').select('*,pm_projects(name,key)').eq('project_id', projectId));
    return list.map((r): ProjectInvite => {
      const p = (Array.isArray(r.pm_projects) ? r.pm_projects[0] : r.pm_projects) as Row | null;
      return { id: String(r.id), projectId, projectName: String(p?.name ?? ''), projectKey: String(p?.key ?? ''), role: r.role as ProjectInvite['role'], createdBy: String(r.created_by), active: Boolean(r.active), createdAt: ts(r.created_at) };
    });
  }, onData);
}
export async function createProjectInvite(project: Project, _uid: string, role: Exclude<MemberRole, 'owner'>): Promise<string> {
  const id = newId();
  await send(db().from('pm_invites').insert({ id, project_id: project.id, role }));
  return `${project.id}:${id}`;
}
export async function toggleProjectInvite(projectId: string, inviteId: string, active: boolean): Promise<void> {
  await change(db().from('pm_invites').update({ active }).eq('project_id', projectId).eq('id', inviteId), 'change that invite');
}
export async function deleteProjectInvite(projectId: string, inviteId: string): Promise<void> {
  await change(db().from('pm_invites').delete().eq('project_id', projectId).eq('id', inviteId), 'delete that invite');
}
export async function joinProjectByInviteCode(code: string): Promise<string> {
  const { projectId, inviteId } = parseInviteCode(code);
  const { error } = await db().rpc('pm_join', { p_project: projectId, p_invite: inviteId });
  if (error) throw new Error(error.message);
  notify();
  return projectId;
}

// ---------- sprints ----------
export function subscribeProjectSprints(projectId: string, onData: (s: Sprint[]) => void): Unsub {
  return watch(['pm_sprints'], async () => (await rows(db().from('pm_sprints').select('*').eq('project_id', projectId).order('start_date', { ascending: true }))).map(mapSprint), onData);
}
export async function createSprint(
  projectId: string, _uid: string,
  input: { name: string; goal?: string; status?: SprintStatus; startDate: string; endDate: string },
): Promise<string> {
  const id = newId();
  await send(db().from('pm_sprints').insert({
    id, project_id: projectId, name: clamp(input.name, SCHEMA_LIMITS.SPRINT_NAME_MAX), goal: opt(input.goal, SCHEMA_LIMITS.SPRINT_GOAL_MAX),
    status: input.status ?? 'planned', start_date: input.startDate, end_date: input.endDate,
  }));
  return id;
}
export async function updateSprint(
  projectId: string, sprintId: string,
  patch: { name?: string; goal?: string; status?: SprintStatus; startDate?: string; endDate?: string },
): Promise<void> {
  const row: Row = {};
  if (patch.name !== undefined) row.name = clamp(patch.name, SCHEMA_LIMITS.SPRINT_NAME_MAX);
  if (patch.goal !== undefined) row.goal = opt(patch.goal, SCHEMA_LIMITS.SPRINT_GOAL_MAX);
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.startDate !== undefined) row.start_date = patch.startDate;
  if (patch.endDate !== undefined) row.end_date = patch.endDate;
  if (Object.keys(row).length) await change(db().from('pm_sprints').update(row).eq('project_id', projectId).eq('id', sprintId), 'change this sprint');
}
export async function deleteSprint(projectId: string, sprintId: string): Promise<void> {
  await change(db().from('pm_sprints').delete().eq('project_id', projectId).eq('id', sprintId), 'delete this sprint');
}

// ---------- tasks ----------
export function subscribeProjectTasks(projectId: string, onData: (t: Task[]) => void): Unsub {
  return watch(['pm_tasks', 'profiles'], async () => {
    const [list, m] = await Promise.all([rows(db().from('pm_tasks').select('*').eq('project_id', projectId).order('sort_order', { ascending: true })), loadNames()]);
    return list.map((r) => mapTask(r, m));
  }, onData);
}
export async function fetchUserTasksAcrossProjects(uid: string, refs: UserProjectRef[]): Promise<Array<Task & { projectName: string; projectKey: string }>> {
  const active = refs.filter((r) => r.status === 'active');
  if (!active.length) return [];
  const [list, m] = await Promise.all([rows(db().from('pm_tasks').select('*').eq('assignee_id', uid).in('project_id', active.map((r) => r.projectId))), loadNames()]);
  return list.flatMap((r) => {
    const ref = active.find((x) => x.projectId === String(r.project_id));
    return ref ? [{ ...mapTask(r, m), projectName: ref.name, projectKey: ref.key }] : [];
  });
}
export async function createTask(projectId: string, _uid: string, input: TaskInput & { title: string }): Promise<string> {
  const id = newId();
  const row = taskPatch({ status: 'todo', priority: 'medium', points: 1, labels: [], order: Date.now(), ...input });
  await send(db().from('pm_tasks').insert({ id, project_id: projectId, ...row }));
  return id;
}
export async function updateTask(projectId: string, taskId: string, patch: TaskInput): Promise<void> {
  const row = taskPatch(patch);
  if (Object.keys(row).length) await change(db().from('pm_tasks').update(row).eq('project_id', projectId).eq('id', taskId), 'change this task');
}
export async function deleteTask(projectId: string, taskId: string): Promise<void> {
  await change(db().from('pm_tasks').delete().eq('project_id', projectId).eq('id', taskId), 'delete this task');
}

// ---------- subtasks and comments ----------
export function subscribeSubtasks(projectId: string, taskId: string, onData: (s: Subtask[]) => void): Unsub {
  return watch(['pm_subtasks'], async () =>
    (await rows(db().from('pm_subtasks').select('*').eq('project_id', projectId).eq('task_id', taskId).order('created_at', { ascending: true }))).map((r): Subtask => ({
      id: String(r.id), taskId, projectId, title: String(r.title), completed: Boolean(r.completed), createdBy: String(r.created_by), createdAt: ts(r.created_at), updatedAt: ts(r.updated_at),
    })), onData);
}
export async function addSubtask(projectId: string, taskId: string, _uid: string, title: string): Promise<void> {
  await send(db().from('pm_subtasks').insert({ project_id: projectId, task_id: taskId, title: clamp(title, SCHEMA_LIMITS.SUBTASK_TITLE_MAX) }));
}
export async function toggleSubtask(projectId: string, taskId: string, subtaskId: string, completed: boolean): Promise<void> {
  await change(db().from('pm_subtasks').update({ completed }).eq('project_id', projectId).eq('task_id', taskId).eq('id', subtaskId), 'change this subtask');
}
export async function deleteSubtask(projectId: string, taskId: string, subtaskId: string): Promise<void> {
  await change(db().from('pm_subtasks').delete().eq('project_id', projectId).eq('task_id', taskId).eq('id', subtaskId), 'delete this subtask');
}
export function subscribeTaskComments(projectId: string, taskId: string, onData: (c: TaskComment[]) => void): Unsub {
  return watch(['pm_comments'], async () => {
    const [list, m] = await Promise.all([rows(db().from('pm_comments').select('*').eq('project_id', projectId).eq('task_id', taskId).order('created_at', { ascending: true })), loadNames()]);
    return list.map((r): TaskComment => ({
      id: String(r.id), taskId, projectId, authorId: String(r.author_id), authorName: nameOf(m, r.author_id) ?? 'Member', body: String(r.body), createdAt: ts(r.created_at),
    }));
  }, onData);
}
export async function addTaskComment(projectId: string, taskId: string, _author: { uid: string; displayName: string; photoURL?: string }, body: string): Promise<void> {
  await send(db().from('pm_comments').insert({ project_id: projectId, task_id: taskId, body: clamp(body, SCHEMA_LIMITS.COMMENT_BODY_MAX) }));
}
export async function deleteTaskComment(projectId: string, taskId: string, commentId: string): Promise<void> {
  await change(db().from('pm_comments').delete().eq('project_id', projectId).eq('task_id', taskId).eq('id', commentId), 'delete this comment');
}

// ---------- sample workspace ----------
export async function createSampleWorkspace(uid: string, displayName: string, photoURL?: string): Promise<string> {
  const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
  const projectId = await createProject(uid, displayName, photoURL, {
    name: 'Core Platform Launch', key: 'CORE', description: 'Sample project: infrastructure, API rollout and onboarding.', targetDate: day(28),
  });
  const s1 = await createSprint(projectId, uid, { name: 'Sprint 1 — Foundation', goal: 'Authentication, webhooks and the main board.', status: 'active', startDate: day(-4), endDate: day(10) });
  const s2 = await createSprint(projectId, uid, { name: 'Sprint 2 — Polish & Beta', goal: 'Performance, exports and beta feedback.', status: 'planned', startDate: day(11), endDate: day(25) });
  const tasks: Array<TaskInput & { title: string }> = [
    { title: 'Finalize token rotation and session expiry', status: 'done', priority: 'high', assigneeId: uid, sprintId: s1, points: 5, startDate: day(-4), dueDate: day(-1), labels: ['security'] },
    { title: 'Webhook retry queue with backoff', status: 'in_progress', priority: 'urgent', assigneeId: uid, sprintId: s1, points: 8, startDate: day(-2), dueDate: day(6), labels: ['backend'] },
    { title: 'Audit keyboard shortcuts and focus contrast', status: 'in_review', priority: 'medium', sprintId: s1, points: 3, dueDate: day(8), labels: ['a11y'] },
    { title: 'CSV and JSON project report exporter', status: 'todo', priority: 'medium', assigneeId: uid, sprintId: s2, points: 5, startDate: day(11), dueDate: day(20), labels: ['reports'] },
    { title: 'Load-test script for 10k listeners', status: 'backlog', priority: 'low', sprintId: s2, points: 8, labels: ['perf'] },
    { title: 'Customer beta onboarding checklist', status: 'todo', priority: 'high', sprintId: s2, points: 2, startDate: day(12), dueDate: day(16), labels: ['onboarding'] },
  ];
  for (const t of tasks) await createTask(projectId, uid, t);
  return projectId;
}
