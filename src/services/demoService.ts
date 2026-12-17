/**
 * In-memory implementation of the pmService API used by "Try the demo".
 * Nothing here touches Firebase: data lives in module state and is lost on refresh.
 */
import { Timestamp } from 'firebase/firestore';
import type {
  Project,
  ProjectInvite,
  ProjectMember,
  ProjectStatus,
  MemberRole,
  Sprint,
  SprintStatus,
  Subtask,
  Task,
  TaskComment,
  TaskPriority,
  TaskStatus,
  UserPrivateInfo,
  UserProfile,
  UserProjectRef,
} from '../types/pm';
import { DEMO_UID } from './demoMode';
import { publish, type ProjectsShare } from '../lib/kmeSuite';

type Unsub = () => void;
type Listener = () => void;

const state = {
  projects: [] as Project[],
  members: [] as ProjectMember[],
  invites: [] as ProjectInvite[],
  sprints: [] as Sprint[],
  tasks: [] as Task[],
  subtasks: [] as Subtask[],
  comments: [] as TaskComment[],
  refs: [] as UserProjectRef[],
  profile: null as UserProfile | null,
  counter: 0,
};

const listeners = new Set<Listener>();
const notify = () => {
  listeners.forEach((l) => l());
  shareProjects();
};

/** Publishes a project summary so KME BI and other KME apps can use it (demo data only). */
function shareProjects(): void {
  if (!state.projects.length) return;
  const today = new Date().toISOString().slice(0, 10);
  const share: ProjectsShare = {
    items: state.projects.map((p) => {
      const tasks = state.tasks.filter((t) => t.projectId === p.id);
      const done = tasks.filter((t) => t.status === 'done').length;
      const overdue = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today).length;
      return {
        id: p.id,
        code: p.key,
        name: p.name,
        manager: state.profile?.displayName ?? 'Project lead',
        progressPct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
        taskCount: tasks.length,
        doneCount: done,
        points: tasks.reduce((n, t) => n + (t.points || 0), 0),
        donePoints: tasks.filter((t) => t.status === 'done').reduce((n, t) => n + (t.points || 0), 0),
        nextTask:
          tasks
            .filter((t) => t.status !== 'done')
            .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))[0]?.title ?? 'All tasks complete',
        teamSize: state.members.filter((m) => m.projectId === p.id).length || 1,
        status: overdue >= 2 ? 'critical' : overdue === 1 ? 'warning' : 'nominal',
        dueDate: p.targetDate ?? '',
      };
    }),
  };
  publish('projects', share, 'KME Projects');
}
const watch = (compute: () => void): Unsub => {
  listeners.add(compute);
  compute();
  return () => listeners.delete(compute);
};
const id = (p: string) => `${p}_${++state.counter}_${Math.random().toString(36).slice(2, 7)}`;
const now = () => Timestamp.now();
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v), (_k, val) => val) as T;
// Timestamps don't survive JSON cloning, so snapshots are shallow copies instead.
const snap = <T extends object>(arr: T[]): T[] => arr.map((x) => ({ ...x }));
void clone;

export async function syncUserAccount(): Promise<UserPrivateInfo | null> {
  return null;
}
export async function updateUserProfileTitle(uid: string, displayName: string, jobTitle: string) {
  state.profile = { uid, displayName, jobTitle, updatedAt: now() };
  notify();
}
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  return state.profile ?? { uid, displayName: 'Demo User' };
}
export function subscribeUserProjectRefs(_uid: string, onData: (r: UserProjectRef[]) => void): Unsub {
  return watch(() => onData(snap(state.refs)));
}
export async function fetchProjectById(projectId: string) {
  const p = state.projects.find((x) => x.id === projectId);
  return p ? { ...p } : null;
}
export function subscribeProject(projectId: string, onData: (p: Project | null) => void): Unsub {
  return watch(() => {
    const p = state.projects.find((x) => x.id === projectId);
    onData(p ? { ...p } : null);
  });
}
export async function createProject(
  uid: string,
  displayName: string,
  photoURL: string | undefined,
  input: { name: string; key: string; description?: string; targetDate?: string },
): Promise<string> {
  const projectId = id('prj');
  const key = input.key.trim().toUpperCase();
  state.projects.push({
    id: projectId, name: input.name.trim() || 'Untitled', key, description: input.description,
    ownerId: uid, status: 'active', targetDate: input.targetDate, taskCounter: 0,
    createdAt: now(), updatedAt: now(),
  });
  state.members.push({ uid, projectId, role: 'owner', displayName, photoURL, joinedAt: now() });
  state.refs.unshift({ projectId, name: input.name.trim() || 'Untitled', key, role: 'owner', status: 'active', addedAt: now() });
  notify();
  return projectId;
}
export async function updateProjectDetails(
  projectId: string,
  _uid: string,
  patch: { name?: string; description?: string; status?: ProjectStatus; targetDate?: string },
) {
  const p = state.projects.find((x) => x.id === projectId);
  if (!p) return;
  Object.assign(p, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)), { updatedAt: now() });
  const r = state.refs.find((x) => x.projectId === projectId);
  if (r) {
    if (patch.name) r.name = patch.name;
    if (patch.status) r.status = patch.status;
  }
  notify();
}
export async function deleteProject(projectId: string) {
  state.projects = state.projects.filter((x) => x.id !== projectId);
  state.members = state.members.filter((x) => x.projectId !== projectId);
  state.sprints = state.sprints.filter((x) => x.projectId !== projectId);
  state.tasks = state.tasks.filter((x) => x.projectId !== projectId);
  state.refs = state.refs.filter((x) => x.projectId !== projectId);
  notify();
}
export async function removeStaleProjectRef(_uid: string, projectId: string) {
  state.refs = state.refs.filter((x) => x.projectId !== projectId);
  notify();
}
export function subscribeProjectMembers(projectId: string, onData: (m: ProjectMember[]) => void): Unsub {
  return watch(() => onData(snap(state.members.filter((m) => m.projectId === projectId))));
}
export async function updateMemberRole(projectId: string, memberId: string, role: Exclude<MemberRole, 'owner'>) {
  const m = state.members.find((x) => x.projectId === projectId && x.uid === memberId);
  if (m) m.role = role;
  notify();
}
export async function removeProjectMember(projectId: string, memberId: string) {
  state.members = state.members.filter((x) => !(x.projectId === projectId && x.uid === memberId));
  notify();
}
export function subscribeProjectInvites(projectId: string, onData: (i: ProjectInvite[]) => void): Unsub {
  return watch(() => onData(snap(state.invites.filter((i) => i.projectId === projectId))));
}
export async function createProjectInvite(project: Project, uid: string, role: Exclude<MemberRole, 'owner'>) {
  const inviteId = id('inv');
  state.invites.push({
    id: inviteId, projectId: project.id, projectName: project.name, projectKey: project.key,
    role, createdBy: uid, active: true, createdAt: now(),
  });
  notify();
  return `${project.id}:${inviteId}`;
}
export async function toggleProjectInvite(projectId: string, inviteId: string, active: boolean) {
  const i = state.invites.find((x) => x.projectId === projectId && x.id === inviteId);
  if (i) i.active = active;
  notify();
}
export async function deleteProjectInvite(projectId: string, inviteId: string) {
  state.invites = state.invites.filter((x) => !(x.projectId === projectId && x.id === inviteId));
  notify();
}
export async function joinProjectByInviteCode(): Promise<string> {
  throw new Error('Joining by invite is not available in the demo.');
}
export function subscribeProjectSprints(projectId: string, onData: (s: Sprint[]) => void): Unsub {
  return watch(() =>
    onData(snap(state.sprints.filter((s) => s.projectId === projectId)).sort((a, b) => a.startDate.localeCompare(b.startDate))),
  );
}
export async function createSprint(
  projectId: string,
  uid: string,
  input: { name: string; goal?: string; status?: SprintStatus; startDate: string; endDate: string },
) {
  const sprintId = id('spr');
  state.sprints.push({
    id: sprintId, projectId, name: input.name, goal: input.goal, status: input.status ?? 'planned',
    startDate: input.startDate, endDate: input.endDate, createdBy: uid, createdAt: now(), updatedAt: now(),
  });
  notify();
  return sprintId;
}
export async function updateSprint(
  projectId: string,
  sprintId: string,
  patch: { name?: string; goal?: string; status?: SprintStatus; startDate?: string; endDate?: string },
) {
  const s = state.sprints.find((x) => x.projectId === projectId && x.id === sprintId);
  if (s) Object.assign(s, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)), { updatedAt: now() });
  notify();
}
export async function deleteSprint(projectId: string, sprintId: string) {
  state.sprints = state.sprints.filter((x) => !(x.projectId === projectId && x.id === sprintId));
  state.tasks.forEach((t) => {
    if (t.projectId === projectId && t.sprintId === sprintId) delete t.sprintId;
  });
  notify();
}
export function subscribeProjectTasks(projectId: string, onData: (t: Task[]) => void): Unsub {
  return watch(() => onData(snap(state.tasks.filter((t) => t.projectId === projectId)).sort((a, b) => a.order - b.order)));
}
export async function fetchUserTasksAcrossProjects(uid: string, refs: UserProjectRef[]) {
  const out: Array<Task & { projectName: string; projectKey: string }> = [];
  for (const r of refs.filter((x) => x.status === 'active')) {
    for (const t of state.tasks.filter((x) => x.projectId === r.projectId && x.assigneeId === uid)) {
      out.push({ ...t, projectName: r.name, projectKey: r.key });
    }
  }
  return out;
}
type TaskInput = {
  title: string; description?: string; status?: TaskStatus; priority?: TaskPriority; assigneeId?: string;
  assigneeName?: string; sprintId?: string; points?: number; startDate?: string; dueDate?: string; labels?: string[];
};
export async function createTask(projectId: string, uid: string, input: TaskInput) {
  const p = state.projects.find((x) => x.id === projectId);
  if (!p) throw new Error('Project does not exist.');
  p.taskCounter += 1;
  const taskId = id('tsk');
  const t: Task = {
    id: taskId, projectId, issueKey: `${p.key}-${p.taskCounter}`, title: input.title.trim() || 'Untitled Task',
    status: input.status ?? 'todo', priority: input.priority ?? 'medium',
    points: Math.max(0, Math.min(100, Math.round(input.points ?? 1))), labels: (input.labels ?? []).slice(0, 6),
    order: Date.now() + state.counter, createdBy: uid, createdAt: now(), updatedAt: now(),
  };
  for (const k of ['description', 'assigneeId', 'assigneeName', 'sprintId', 'startDate', 'dueDate'] as const) {
    if (input[k]) (t as unknown as Record<string, unknown>)[k] = input[k];
  }
  state.tasks.push(t);
  notify();
  return taskId;
}
export async function updateTask(projectId: string, taskId: string, patch: Partial<TaskInput & { order: number }>) {
  const t = state.tasks.find((x) => x.projectId === projectId && x.id === taskId);
  if (!t) return;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (v === '' && ['description', 'assigneeId', 'assigneeName', 'sprintId', 'startDate', 'dueDate'].includes(k)) {
      delete (t as unknown as Record<string, unknown>)[k];
    } else {
      (t as unknown as Record<string, unknown>)[k] = v;
    }
  }
  t.updatedAt = now();
  notify();
}
export async function deleteTask(projectId: string, taskId: string) {
  state.tasks = state.tasks.filter((x) => !(x.projectId === projectId && x.id === taskId));
  state.subtasks = state.subtasks.filter((x) => x.taskId !== taskId);
  state.comments = state.comments.filter((x) => x.taskId !== taskId);
  notify();
}
export function subscribeSubtasks(projectId: string, taskId: string, onData: (s: Subtask[]) => void): Unsub {
  return watch(() => onData(snap(state.subtasks.filter((s) => s.projectId === projectId && s.taskId === taskId))));
}
export async function addSubtask(projectId: string, taskId: string, uid: string, title: string) {
  state.subtasks.push({ id: id('sub'), projectId, taskId, title, completed: false, createdBy: uid, createdAt: now(), updatedAt: now() });
  notify();
}
export async function toggleSubtask(projectId: string, taskId: string, subtaskId: string, completed: boolean) {
  const s = state.subtasks.find((x) => x.id === subtaskId && x.taskId === taskId);
  if (s) s.completed = completed;
  notify();
}
export async function deleteSubtask(projectId: string, taskId: string, subtaskId: string) {
  state.subtasks = state.subtasks.filter((x) => x.id !== subtaskId);
  notify();
}
export function subscribeTaskComments(projectId: string, taskId: string, onData: (c: TaskComment[]) => void): Unsub {
  return watch(() => onData(snap(state.comments.filter((c) => c.projectId === projectId && c.taskId === taskId))));
}
export async function addTaskComment(
  projectId: string,
  taskId: string,
  author: { uid: string; displayName: string; photoURL?: string },
  body: string,
) {
  state.comments.push({
    id: id('cmt'), projectId, taskId, authorId: author.uid, authorName: author.displayName,
    authorPhotoURL: author.photoURL, body, createdAt: now(),
  });
  notify();
}
export async function deleteTaskComment(projectId: string, taskId: string, commentId: string) {
  state.comments = state.comments.filter((x) => x.id !== commentId);
  notify();
}

export async function createSampleWorkspace(uid: string, displayName: string, photoURL?: string): Promise<string> {
  const fmt = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const projectId = await createProject(uid, displayName, photoURL, {
    name: 'Core Platform Launch', key: 'CORE',
    description: 'Q4 infrastructure, API v2 rollout, and customer onboarding experience.', targetDate: fmt(28),
  });
  // Teammates so assignee filters, workload and roles have something to show.
  const mates: Array<[string, string, MemberRole]> = [
    ['demo-ava', 'Ava Chen', 'admin'],
    ['demo-marcus', 'Marcus Lee', 'member'],
    ['demo-sofia', 'Sofia Ortiz', 'viewer'],
  ];
  for (const [muid, name, role] of mates) {
    state.members.push({ uid: muid, projectId, role, displayName: name, joinedAt: now() });
  }
  const s1 = await createSprint(projectId, uid, {
    name: 'Sprint 14 — Foundation', goal: 'Complete authentication hardening, webhook delivery, and primary board interactions.',
    status: 'active', startDate: fmt(-4), endDate: fmt(10),
  });
  const s2 = await createSprint(projectId, uid, {
    name: 'Sprint 15 — Polish & Beta', goal: 'Performance benchmarks, export pipelines, and customer beta feedback.',
    status: 'planned', startDate: fmt(11), endDate: fmt(25),
  });
  const tasks: TaskInput[] = [
    { title: 'Finalize OAuth token rotation and session expiry handling', description: 'Ensure silent refresh handles 401 responses cleanly across concurrent requests.', status: 'done', priority: 'high', assigneeId: uid, assigneeName: displayName, sprintId: s1, points: 5, startDate: fmt(-4), dueDate: fmt(-1), labels: ['security', 'auth'] },
    { title: 'Implement real-time webhook retry queue with exponential backoff', description: 'Add dead-letter inspection and manual replay controls for failed endpoints.', status: 'in_progress', priority: 'urgent', assigneeId: uid, assigneeName: displayName, sprintId: s1, points: 8, startDate: fmt(-2), dueDate: fmt(3), labels: ['backend', 'api'] },
    { title: 'Audit workspace keyboard shortcuts and focus ring contrast', description: 'Verify WCAG AA contrast and arrow-key navigation across board and list views.', status: 'in_review', priority: 'medium', assigneeId: 'demo-ava', assigneeName: 'Ava Chen', sprintId: s1, points: 3, startDate: fmt(0), dueDate: fmt(5), labels: ['accessibility', 'ui'] },
    { title: 'Build CSV and JSON project report exporter', description: 'Allow leads to export filtered sprint tasks and point totals.', status: 'todo', priority: 'medium', assigneeId: 'demo-marcus', assigneeName: 'Marcus Lee', sprintId: s1, points: 3, startDate: fmt(2), dueDate: fmt(8), labels: ['reporting'] },
    { title: 'Prepare production load-test script for 10k concurrent listeners', description: 'Benchmark read/write units and latency under simulated team collaboration.', status: 'backlog', priority: 'low', sprintId: s2, points: 5, startDate: fmt(11), dueDate: fmt(19), labels: ['performance'] },
    { title: 'Customer beta onboarding checklist', status: 'todo', priority: 'high', assigneeId: 'demo-marcus', assigneeName: 'Marcus Lee', sprintId: s2, points: 2, startDate: fmt(12), dueDate: fmt(16), labels: ['onboarding'] },
  ];
  for (const t of tasks) await createTask(projectId, uid, t);
  return projectId;
}

export function resetDemoData() {
  state.projects = []; state.members = []; state.invites = []; state.sprints = [];
  state.tasks = []; state.subtasks = []; state.comments = []; state.refs = [];
  state.profile = null; state.counter = 0;
  notify();
}

export { DEMO_UID };
