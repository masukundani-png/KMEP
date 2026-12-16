/**
 * Executable security-rules tests for Cadence (Firestore emulator).
 * Run with: npm run test:rules
 * Covers the 12 "Dirty Dozen" payloads from security_spec.md plus access-control regressions.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, deleteDoc, doc, getDoc, getDocs, collection, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;

const asUser = (uid: string, verified = true) =>
  env.authenticatedContext(uid, { email_verified: verified, email: `${uid}@example.com` }).firestore();

const now = Timestamp.now();

const validTask = (over: Record<string, unknown> = {}) => ({
  projectId: 'proj_1',
  issueKey: 'CAD-9',
  title: 'A task',
  status: 'todo',
  priority: 'medium',
  points: 3,
  labels: ['web'],
  order: 1000,
  createdBy: 'user_a',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...over,
});

const member = (uid: string, role: string) => ({
  uid, projectId: 'proj_1', role, displayName: uid, joinedAt: now,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'cadence-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});

afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'projects/proj_1'), {
      name: 'Cadence', key: 'CAD', ownerId: 'user_a', status: 'active',
      taskCounter: 1, createdAt: now, updatedAt: now,
    });
    await setDoc(doc(db, 'projects/proj_1/members/user_a'), member('user_a', 'owner'));
    await setDoc(doc(db, 'projects/proj_1/members/user_member'), member('user_member', 'member'));
    await setDoc(doc(db, 'projects/proj_1/members/user_viewer'), member('user_viewer', 'viewer'));
    await setDoc(doc(db, 'projects/proj_1/tasks/task_1'), validTask({
      issueKey: 'CAD-1', createdAt: now, updatedAt: now,
    }));
    await setDoc(doc(db, 'projects/proj_removed/tasks/t'), validTask({
      projectId: 'proj_removed', createdBy: 'ex_member', createdAt: now, updatedAt: now,
    }));
    await setDoc(doc(db, 'users/user_a/private/info'), {
      uid: 'user_a', email: 'a@example.com', seededSample: false, createdAt: now, updatedAt: now,
    });
  });
});

describe('Dirty Dozen', () => {
  it('1 rejects shadow fields on task create', async () => {
    await assertFails(setDoc(doc(asUser('user_a'), 'projects/proj_1/tasks/t1'), validTask({ isAdminApproved: true })));
  });
  it('2 rejects createdBy spoofing', async () => {
    await assertFails(setDoc(doc(asUser('user_member'), 'projects/proj_1/tasks/t2'), validTask({ createdBy: 'user_a' })));
  });
  it('3 rejects unverified email project create', async () => {
    const db = asUser('u_unv', false);
    await assertFails(setDoc(doc(db, 'projects/proj_unv'), {
      name: 'X', key: 'UNV', ownerId: 'u_unv', status: 'active', taskCounter: 0,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });
  it('4 blocks reading another user\'s private info', async () => {
    await assertFails(getDoc(doc(asUser('user_b'), 'users/user_a/private/info')));
    await assertSucceeds(getDoc(doc(asUser('user_a'), 'users/user_a/private/info')));
  });
  it('5 rejects poisoned path ids', async () => {
    await assertFails(setDoc(doc(asUser('user_a'), 'projects/bad$id!'), {
      name: 'X', key: 'BAD', ownerId: 'user_a', status: 'active', taskCounter: 0,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });
  it('6 blocks self-promotion to owner', async () => {
    await assertFails(updateDoc(doc(asUser('user_member'), 'projects/proj_1/members/user_member'), { role: 'owner' }));
  });
  it('7 blocks orphan task writes by non-members', async () => {
    await assertFails(setDoc(doc(asUser('outsider'), 'projects/proj_1/tasks/t7'), validTask({ createdBy: 'outsider' })));
  });
  it('8 rejects client-forged timestamps', async () => {
    await assertFails(setDoc(doc(asUser('user_a'), 'projects/proj_1/tasks/t8'),
      validTask({ createdAt: Timestamp.fromDate(new Date('2020-01-01')), updatedAt: Timestamp.fromDate(new Date('2020-01-01')) })));
  });
  it('9 rejects immutable field tampering', async () => {
    await assertFails(updateDoc(doc(asUser('user_a'), 'projects/proj_1/tasks/task_1'), { createdBy: 'someone_else', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(asUser('user_a'), 'projects/proj_1/tasks/task_1'), { issueKey: 'CAD-99', updatedAt: serverTimestamp() }));
  });
  it('10 rejects oversized strings', async () => {
    await assertFails(setDoc(doc(asUser('user_a'), 'projects/proj_1/tasks/t10'), validTask({ title: 'A'.repeat(2000) })));
  });
  it('11 rejects poisoned label arrays', async () => {
    const db = asUser('user_a');
    await assertFails(setDoc(doc(db, 'projects/proj_1/tasks/t11a'), validTask({ labels: [12345] })));
    await assertFails(setDoc(doc(db, 'projects/proj_1/tasks/t11b'), validTask({ labels: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })));
  });
  it('11b rejects non-string / oversized labels past index 0', async () => {
    const db = asUser('user_a');
    await assertFails(setDoc(doc(db, 'projects/proj_1/tasks/t11c'), validTask({ labels: ['ok', 12345] })));
    await assertFails(setDoc(doc(db, 'projects/proj_1/tasks/t11d'), validTask({ labels: ['ok', 'x'.repeat(5000)] })));
    await assertFails(setDoc(doc(db, 'projects/proj_1/tasks/t11e'), validTask({ labels: ['a', 'b', 'c', 'd', 'e', {}] })));
  });
  it('12 blocks non-member list scraping', async () => {
    await assertFails(getDocs(collection(asUser('outsider'), 'projects/proj_1/tasks')));
    await assertSucceeds(getDocs(collection(asUser('user_member'), 'projects/proj_1/tasks')));
  });
});

describe('Access control', () => {
  it('lets a contributor create a valid task with up to 6 labels', async () => {
    await assertSucceeds(setDoc(doc(asUser('user_member'), 'projects/proj_1/tasks/ok'),
      validTask({ createdBy: 'user_member', labels: ['a', 'b', 'c', 'd', 'e', 'f'] })));
  });
  it('blocks viewers from writing tasks', async () => {
    await assertFails(setDoc(doc(asUser('user_viewer'), 'projects/proj_1/tasks/v'), validTask({ createdBy: 'user_viewer' })));
  });
  it('blocks a removed member from editing or deleting their old task', async () => {
    const db = asUser('ex_member');
    await assertFails(updateDoc(doc(db, 'projects/proj_removed/tasks/t'), { title: 'still mine?', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(db, 'projects/proj_removed/tasks/t')));
  });
  it('lets a task creator who is still a contributor delete their task', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'projects/proj_1/tasks/mine'), validTask({ createdBy: 'user_member', createdAt: now, updatedAt: now }));
    });
    await assertSucceeds(deleteDoc(doc(asUser('user_member'), 'projects/proj_1/tasks/mine')));
  });
  it('blocks a removed author from deleting their comment', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'projects/proj_1/tasks/task_1/comments/c1'), {
        taskId: 'task_1', projectId: 'proj_1', authorId: 'ex_member', authorName: 'Ex', body: 'hi', createdAt: now,
      });
    });
    await assertFails(deleteDoc(doc(asUser('ex_member'), 'projects/proj_1/tasks/task_1/comments/c1')));
    await assertSucceeds(deleteDoc(doc(asUser('user_a'), 'projects/proj_1/tasks/task_1/comments/c1')));
  });
  it('blocks non-owners from deleting the project', async () => {
    await assertFails(deleteDoc(doc(asUser('user_member'), 'projects/proj_1')));
  });
});
