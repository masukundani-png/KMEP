import { afterEach, describe, expect, it } from 'vitest';
import {
  createProject, createProjectInvite, createTask, deleteTask, joinProjectByInviteCode, mapMember, mapTask, parseInviteCode, setClientForTest,
  taskPatch, updateMemberRole, updateTask, type Client, type Query,
} from './supabaseService';

type Call = { table: string; op: string; arg?: unknown; filters: Record<string, unknown>; selected?: string };
/** A fake Supabase client. `reply` decides what each write returns; reads return `tables`. */
function fake(reply: (c: Call) => { data?: unknown; error?: { message: string } } = () => ({ data: [{ id: 'x' }] }), rpcReply: { error?: { message: string } } = {}) {
  const calls: Call[] = [];
  const rpcs: Array<{ fn: string; args: unknown }> = [];
  const client: Client = {
    from(table) {
      const call: Call = { table, op: 'select', filters: {} };
      const q: Query = {
        select: (cols) => { call.selected = cols; return q; }, order: () => q, maybeSingle: () => q,
        eq: (c, v) => { call.filters[c] = v; return q; }, in: (c, v) => { call.filters[c] = v; return q; },
        insert: (rows) => { call.op = 'insert'; call.arg = rows; return q; },
        update: (row) => { call.op = 'update'; call.arg = row; return q; },
        delete: () => { call.op = 'delete'; return q; },
        then: (res, rej) => { calls.push(call); const r = reply(call); return Promise.resolve({ data: r.data ?? null, error: r.error ?? null }).then(res, rej); },
      };
      return q;
    },
    rpc: (fn, args) => { rpcs.push({ fn, args }); return Promise.resolve({ data: null, error: rpcReply.error ?? null }); },
  };
  return { client, calls, rpcs };
}
afterEach(() => setClientForTest(null));

const UUID_A = '11111111-1111-1111-1111-111111111111';
const UUID_B = '22222222-2222-2222-2222-222222222222';

describe('mapping', () => {
  it('maps a task row, looking the assignee up by name', () => {
    const t = mapTask({ id: 't', project_id: 'p', issue_key: 'CORE-3', title: 'T', description: null, status: 'todo', priority: 'high', assignee_id: 'u1', sprint_id: null, points: 3, start_date: null, due_date: '2026-12-31', labels: ['a'], sort_order: 5, created_by: 'u1', created_at: '2026-01-01T00:00:00Z' }, new Map([['u1', 'Ava']]));
    expect(t).toMatchObject({ issueKey: 'CORE-3', assigneeName: 'Ava', assigneeId: 'u1', sprintId: undefined, dueDate: '2026-12-31', order: 5, labels: ['a'] });
    expect(t.createdAt?.toDate().getUTCFullYear()).toBe(2026);
  });
  it('falls back to "Member" when a profile name is missing', () => {
    expect(mapMember({ user_id: 'u9', project_id: 'p', role: 'viewer' }, new Map()).displayName).toBe('Member');
  });
});

describe('task patches', () => {
  it('clears optional fields on an empty string and never stores the assignee name', () => {
    expect(taskPatch({ description: '', assigneeId: '', sprintId: '', startDate: '', dueDate: '', assigneeName: 'Ava' })).toEqual({
      description: null, assignee_id: null, sprint_id: null, start_date: null, due_date: null,
    });
  });
  it('clamps points, trims and limits labels', () => {
    const r = taskPatch({ points: 500, labels: [' a ', '', 'b'.repeat(40), '1', '2', '3', '4', '5'] });
    expect(r.points).toBe(100);
    expect((r.labels as string[]).length).toBe(6);
    expect((r.labels as string[])[1]).toHaveLength(32);
  });
});

describe('invite codes', () => {
  it('accepts projectId:inviteId and rejects anything else', () => {
    expect(parseInviteCode(` ${UUID_A}:${UUID_B} `)).toEqual({ projectId: UUID_A, inviteId: UUID_B });
    for (const bad of ['', 'abc', `${UUID_A}`, `${UUID_A}:x`, `${UUID_A}:${UUID_B}:extra`]) expect(() => parseInviteCode(bad)).toThrow(/format/);
  });
  it('joins through the database function, which decides the role', async () => {
    const f = fake(); setClientForTest(f.client);
    expect(await joinProjectByInviteCode(`${UUID_A}:${UUID_B}`)).toBe(UUID_A);
    expect(f.rpcs).toEqual([{ fn: 'pm_join', args: { p_project: UUID_A, p_invite: UUID_B } }]);
  });
  it('shows the database reason when the invite is refused', async () => {
    setClientForTest(fake(undefined, { error: { message: 'This invite link has been deactivated.' } }).client);
    await expect(joinProjectByInviteCode(`${UUID_A}:${UUID_B}`)).rejects.toThrow('deactivated');
  });
});

describe('writes', () => {
  it('creates a project with a client id and sends no owner or counter', async () => {
    const f = fake(); setClientForTest(f.client);
    const id = await createProject('u1', 'Ava', undefined, { name: ' Core ', key: 'core', description: '', targetDate: '' });
    const row = f.calls[0].arg as Record<string, unknown>;
    expect(f.calls[0]).toMatchObject({ table: 'pm_projects', op: 'insert' });
    expect(row).toMatchObject({ id, name: 'Core', key: 'CORE', description: null, target_date: null });
    expect(Object.keys(row)).not.toContain('owner_id');
    expect(Object.keys(row)).not.toContain('task_counter');
  });
  it('creates a task without choosing its issue key or author', async () => {
    const f = fake(); setClientForTest(f.client);
    await createTask('p1', 'u1', { title: 'Do it', assigneeId: 'u1' });
    const row = f.calls[0].arg as Record<string, unknown>;
    expect(row).toMatchObject({ project_id: 'p1', title: 'Do it', assignee_id: 'u1', status: 'todo', priority: 'medium', points: 1 });
    for (const k of ['issue_key', 'created_by', 'created_at']) expect(Object.keys(row)).not.toContain(k);
  });
  it('builds an invite code from the new invite id', async () => {
    const f = fake(); setClientForTest(f.client);
    const code = await createProjectInvite({ id: UUID_A } as never, 'u1', 'member');
    expect(code.startsWith(`${UUID_A}:`)).toBe(true);
    expect(f.calls[0].arg).toMatchObject({ project_id: UUID_A, role: 'member' });
  });
  it('treats a change that matches no row as a refused permission', async () => {
    setClientForTest(fake(() => ({ data: [] })).client);
    await expect(updateTask('p1', 't1', { status: 'done' })).rejects.toThrow(/permission to change this task/);
    await expect(deleteTask('p1', 't1')).rejects.toThrow(/permission to delete this task/);
    await expect(updateMemberRole('p1', 'u2', 'admin')).rejects.toThrow(/permission to change that role/);
  });
  it('shows the database message when it refuses a write', async () => {
    setClientForTest(fake(() => ({ error: { message: 'The assignee must be a member of the project.' } })).client);
    await expect(updateTask('p1', 't1', { assigneeId: 'zz' })).rejects.toThrow('must be a member');
  });
  it('sends an update with only the changed fields, scoped to the project and task', async () => {
    const f = fake(); setClientForTest(f.client);
    await updateTask('p1', 't1', { status: 'in_review', order: 7 });
    expect(f.calls[0]).toMatchObject({ table: 'pm_tasks', op: 'update', arg: { status: 'in_review', sort_order: 7 }, filters: { project_id: 'p1', id: 't1' } });
  });
});
