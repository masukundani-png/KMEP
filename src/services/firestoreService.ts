import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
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

function genId(prefix: string): string {
  const raw = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, '')
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${raw.slice(0, 16)}`;
}

function clampStr(val: string | undefined, max: number): string {
  if (!val) return '';
  return val.trim().slice(0, max);
}

function cleanOptionalStr(val: string | undefined, max: number): string | undefined {
  const trimmed = clampStr(val, max);
  return trimmed.length > 0 ? trimmed : undefined;
}

function cleanLabels(labels: string[] | undefined): string[] {
  if (!labels) return [];
  return labels
    .map((l) => l.trim().slice(0, SCHEMA_LIMITS.TASK_LABEL_MAX))
    .filter((l) => l.length > 0)
    .slice(0, SCHEMA_LIMITS.TASK_LABELS_MAX);
}

export async function syncUserAccount(user: User): Promise<UserPrivateInfo | null> {
  const uid = user.uid;
  const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Workspace Member', SCHEMA_LIMITS.USER_NAME_MAX) || 'Member';
  const photoURL = cleanOptionalStr(user.photoURL ?? undefined, 500);
  const email = clampStr(user.email || `${uid}@cadence.local`, 254);

  const profilePath = `users/${uid}`;
  const profileRef = doc(db, 'users', uid);

  try {
    const profileSnap = await getDoc(profileRef);
    const profilePayload: Record<string, unknown> = {
      uid,
      displayName,
      updatedAt: serverTimestamp(),
    };
    if (photoURL) profilePayload.photoURL = photoURL;

    if (!profileSnap.exists()) {
      await setDoc(profileRef, profilePayload);
    } else {
      await updateDoc(profileRef, {
        displayName,
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }

  const privatePath = `users/${uid}/private/info`;
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        seededSample: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { uid, email, seededSample: false };
    }
    return privSnap.data() as UserPrivateInfo;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }
}

export async function updateUserProfileTitle(uid: string, displayName: string, jobTitle: string): Promise<void> {
  const path = `users/${uid}`;
  const cleanName = clampStr(displayName, SCHEMA_LIMITS.USER_NAME_MAX);
  const cleanTitle = clampStr(jobTitle, SCHEMA_LIMITS.JOB_TITLE_MAX);
  if (!cleanName) return;

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      jobTitle: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeUserProjectRefs(
  uid: string,
  onData: (refs: UserProjectRef[]) => void,
): Unsubscribe {
  const path = `users/${uid}/projectRefs`;
  const q = query(collection(db, 'users', uid, 'projectRefs'), orderBy('addedAt', 'desc'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as UserProjectRef));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function fetchProjectById(projectId: string): Promise<Project | null> {
  const path = `projects/${projectId}`;
  try {
    const snap = await getDoc(doc(db, 'projects', projectId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Project, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeProject(
  projectId: string,
  onData: (project: Project | null) => void,
): Unsubscribe {
  const path = `projects/${projectId}`;
  return onSnapshot(
    doc(db, 'projects', projectId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<Project, 'id'>) });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path),
  );
}

export async function createProject(
  uid: string,
  displayName: string,
  photoURL: string | undefined,
  input: { name: string; key: string; description?: string; targetDate?: string },
): Promise<string> {
  const projectId = genId('proj');
  const name = clampStr(input.name, SCHEMA_LIMITS.PROJECT_NAME_MAX) || 'Untitled Project';
  const rawKey = input.key.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, SCHEMA_LIMITS.PROJECT_KEY_MAX);
  const key = rawKey.length >= 2 ? rawKey : 'PROJ';
  const description = cleanOptionalStr(input.description, SCHEMA_LIMITS.PROJECT_DESC_MAX);
  const targetDate = cleanOptionalStr(input.targetDate, 20);
  const memberName = clampStr(displayName, SCHEMA_LIMITS.USER_NAME_MAX) || 'Owner';
  const cleanPhoto = cleanOptionalStr(photoURL, 500);

  const batch = writeBatch(db);

  const projectPayload: Record<string, unknown> = {
    name,
    key,
    ownerId: uid,
    status: 'active',
    taskCounter: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (description) projectPayload.description = description;
  if (targetDate) projectPayload.targetDate = targetDate;

  const memberPayload: Record<string, unknown> = {
    uid,
    projectId,
    role: 'owner',
    displayName: memberName,
    joinedAt: serverTimestamp(),
  };
  if (cleanPhoto) memberPayload.photoURL = cleanPhoto;

  const refPayload: Record<string, unknown> = {
    projectId,
    name,
    key,
    role: 'owner',
    status: 'active',
    addedAt: serverTimestamp(),
  };

  batch.set(doc(db, 'projects', projectId), projectPayload);
  batch.set(doc(db, 'projects', projectId, 'members', uid), memberPayload);
  batch.set(doc(db, 'users', uid, 'projectRefs', projectId), refPayload);

  try {
    await batch.commit();
    return projectId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function updateProjectDetails(
  projectId: string,
  uid: string,
  patch: { name?: string; description?: string; status?: ProjectStatus; targetDate?: string },
): Promise<void> {
  const path = `projects/${projectId}`;
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const refPatch: Record<string, unknown> = {};

  if (patch.name !== undefined) {
    const cleanName = clampStr(patch.name, SCHEMA_LIMITS.PROJECT_NAME_MAX);
    if (cleanName) {
      updatePayload.name = cleanName;
      refPatch.name = cleanName;
    }
  }
  if (patch.description !== undefined) {
    const cleanDesc = clampStr(patch.description, SCHEMA_LIMITS.PROJECT_DESC_MAX);
    updatePayload.description = cleanDesc ? cleanDesc : deleteField();
  }
  if (patch.status !== undefined) {
    updatePayload.status = patch.status;
    refPatch.status = patch.status;
  }
  if (patch.targetDate !== undefined) {
    const cleanTarget = clampStr(patch.targetDate, 20);
    updatePayload.targetDate = cleanTarget ? cleanTarget : deleteField();
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'projects', projectId), updatePayload);
    if (Object.keys(refPatch).length > 0) {
      batch.update(doc(db, 'users', uid, 'projectRefs', projectId), refPatch);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProject(projectId: string, uid: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
    await deleteDoc(doc(db, 'users', uid, 'projectRefs', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function removeStaleProjectRef(uid: string, projectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'projectRefs', projectId));
  } catch {
    // Non-fatal cleanup
  }
}

// Members & Invites
export function subscribeProjectMembers(
  projectId: string,
  onData: (members: ProjectMember[]) => void,
): Unsubscribe {
  const path = `projects/${projectId}/members`;
  const q = query(collection(db, 'projects', projectId, 'members'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ProjectMember));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function updateMemberRole(
  projectId: string,
  memberId: string,
  role: Exclude<MemberRole, 'owner'>,
): Promise<void> {
  const path = `projects/${projectId}/members/${memberId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'members', memberId), { role });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeProjectMember(projectId: string, memberId: string): Promise<void> {
  const path = `projects/${projectId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'members', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeProjectInvites(
  projectId: string,
  onData: (invites: ProjectInvite[]) => void,
): Unsubscribe {
  const path = `projects/${projectId}/invites`;
  const q = query(collection(db, 'projects', projectId, 'invites'), orderBy('createdAt', 'desc'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectInvite, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function createProjectInvite(
  project: Project,
  uid: string,
  role: Exclude<MemberRole, 'owner'>,
): Promise<string> {
  const inviteId = genId('inv');
  const path = `projects/${project.id}/invites/${inviteId}`;
  try {
    await setDoc(doc(db, 'projects', project.id, 'invites', inviteId), {
      projectId: project.id,
      projectName: project.name,
      projectKey: project.key,
      role,
      createdBy: uid,
      active: true,
      createdAt: serverTimestamp(),
    });
    return `${project.id}:${inviteId}`;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleProjectInvite(projectId: string, inviteId: string, active: boolean): Promise<void> {
  const path = `projects/${projectId}/invites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'invites', inviteId), { active });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProjectInvite(projectId: string, inviteId: string): Promise<void> {
  const path = `projects/${projectId}/invites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function joinProjectByInviteCode(
  code: string,
  uid: string,
  displayName: string,
  photoURL?: string,
): Promise<string> {
  const parts = code.trim().split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Invite code must follow the format projectId:inviteId.');
  }
  const [projectId, inviteId] = parts;
  const invitePath = `projects/${projectId}/invites/${inviteId}`;

  let inviteData: ProjectInvite;
  try {
    const snap = await getDoc(doc(db, 'projects', projectId, 'invites', inviteId));
    if (!snap.exists()) {
      throw new Error('Invite code was not found.');
    }
    inviteData = { id: snap.id, ...(snap.data() as Omit<ProjectInvite, 'id'>) };
  } catch (err) {
    if (err instanceof Error && err.message.includes('not found')) throw err;
    handleFirestoreError(err, OperationType.GET, invitePath);
  }

  if (!inviteData.active) {
    throw new Error('This invite link has been deactivated.');
  }

  const cleanName = clampStr(displayName, SCHEMA_LIMITS.USER_NAME_MAX) || 'Member';
  const cleanPhoto = cleanOptionalStr(photoURL, 500);

  const memberPayload: Record<string, unknown> = {
    uid,
    projectId,
    role: inviteData.role,
    displayName: cleanName,
    inviteId,
    joinedAt: serverTimestamp(),
  };
  if (cleanPhoto) memberPayload.photoURL = cleanPhoto;

  const refPayload: Record<string, unknown> = {
    projectId,
    name: inviteData.projectName,
    key: inviteData.projectKey,
    role: inviteData.role,
    status: 'active',
    addedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'projects', projectId, 'members', uid), memberPayload);
    batch.set(doc(db, 'users', uid, 'projectRefs', projectId), refPayload);
    await batch.commit();
    return projectId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}/members/${uid}`);
  }
}

// Sprints
export function subscribeProjectSprints(
  projectId: string,
  onData: (sprints: Sprint[]) => void,
): Unsubscribe {
  const path = `projects/${projectId}/sprints`;
  const q = query(collection(db, 'projects', projectId, 'sprints'), orderBy('startDate', 'asc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sprint, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function createSprint(
  projectId: string,
  uid: string,
  input: { name: string; goal?: string; status?: SprintStatus; startDate: string; endDate: string },
): Promise<string> {
  const sprintId = genId('spr');
  const path = `projects/${projectId}/sprints/${sprintId}`;
  const name = clampStr(input.name, SCHEMA_LIMITS.SPRINT_NAME_MAX) || 'Sprint';
  const goal = cleanOptionalStr(input.goal, SCHEMA_LIMITS.SPRINT_GOAL_MAX);

  const payload: Record<string, unknown> = {
    projectId,
    name,
    status: input.status || 'planned',
    startDate: clampStr(input.startDate, 20),
    endDate: clampStr(input.endDate, 20),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (goal) payload.goal = goal;

  try {
    await setDoc(doc(db, 'projects', projectId, 'sprints', sprintId), payload);
    return sprintId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSprint(
  projectId: string,
  sprintId: string,
  patch: { name?: string; goal?: string; status?: SprintStatus; startDate?: string; endDate?: string },
): Promise<void> {
  const path = `projects/${projectId}/sprints/${sprintId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) {
    const n = clampStr(patch.name, SCHEMA_LIMITS.SPRINT_NAME_MAX);
    if (n) payload.name = n;
  }
  if (patch.goal !== undefined) {
    const g = clampStr(patch.goal, SCHEMA_LIMITS.SPRINT_GOAL_MAX);
    payload.goal = g ? g : deleteField();
  }
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.startDate !== undefined) payload.startDate = clampStr(patch.startDate, 20);
  if (patch.endDate !== undefined) payload.endDate = clampStr(patch.endDate, 20);

  try {
    await updateDoc(doc(db, 'projects', projectId, 'sprints', sprintId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSprint(projectId: string, sprintId: string): Promise<void> {
  const path = `projects/${projectId}/sprints/${sprintId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'sprints', sprintId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Tasks
export function subscribeProjectTasks(
  projectId: string,
  onData: (tasks: Task[]) => void,
): Unsubscribe {
  const path = `projects/${projectId}/tasks`;
  const q = query(collection(db, 'projects', projectId, 'tasks'), orderBy('order', 'asc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function fetchUserTasksAcrossProjects(
  uid: string,
  projectRefs: UserProjectRef[],
): Promise<Array<Task & { projectName: string; projectKey: string }>> {
  const activeRefs = projectRefs.filter((r) => r.status === 'active').slice(0, 12);
  const results: Array<Task & { projectName: string; projectKey: string }> = [];

  for (const ref of activeRefs) {
    const path = `projects/${ref.projectId}/tasks`;
    try {
      const q = query(
        collection(db, 'projects', ref.projectId, 'tasks'),
        where('assigneeId', '==', uid),
        limit(30),
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        results.push({
          id: d.id,
          ...(d.data() as Omit<Task, 'id'>),
          projectName: ref.name,
          projectKey: ref.key,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
  return results;
}

export async function createTask(
  projectId: string,
  uid: string,
  input: {
    title: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    assigneeId?: string;
    assigneeName?: string;
    sprintId?: string;
    points?: number;
    startDate?: string;
    dueDate?: string;
    labels?: string[];
  },
): Promise<string> {
  const taskId = genId('tsk');
  const projectRef = doc(db, 'projects', projectId);
  const taskRef = doc(db, 'projects', projectId, 'tasks', taskId);
  const title = clampStr(input.title, SCHEMA_LIMITS.TASK_TITLE_MAX) || 'Untitled Task';
  const description = cleanOptionalStr(input.description, SCHEMA_LIMITS.TASK_DESC_MAX);
  const assigneeId = cleanOptionalStr(input.assigneeId, 128);
  const assigneeName = cleanOptionalStr(input.assigneeName, SCHEMA_LIMITS.USER_NAME_MAX);
  const sprintId = cleanOptionalStr(input.sprintId, 128);
  const startDate = cleanOptionalStr(input.startDate, 20);
  const dueDate = cleanOptionalStr(input.dueDate, 20);
  const labels = cleanLabels(input.labels);
  const points = Math.max(0, Math.min(SCHEMA_LIMITS.TASK_POINTS_MAX, Math.round(input.points ?? 1)));

  try {
    await runTransaction(db, async (tx) => {
      const projSnap = await tx.get(projectRef);
      if (!projSnap.exists()) {
        throw new Error('Project does not exist.');
      }
      const projData = projSnap.data() as Project;
      const nextCounter = (projData.taskCounter || 0) + 1;
      const issueKey = `${projData.key}-${nextCounter}`;

      const taskPayload: Record<string, unknown> = {
        projectId,
        issueKey,
        title,
        status: input.status || 'todo',
        priority: input.priority || 'medium',
        points,
        labels,
        order: Date.now(),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (description) taskPayload.description = description;
      if (assigneeId) taskPayload.assigneeId = assigneeId;
      if (assigneeName) taskPayload.assigneeName = assigneeName;
      if (sprintId) taskPayload.sprintId = sprintId;
      if (startDate) taskPayload.startDate = startDate;
      if (dueDate) taskPayload.dueDate = dueDate;

      tx.update(projectRef, {
        taskCounter: nextCounter,
        updatedAt: serverTimestamp(),
      });
      tx.set(taskRef, taskPayload);
    });
    return taskId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}/tasks/${taskId}`);
  }
}

export async function updateTask(
  projectId: string,
  taskId: string,
  patch: Partial<{
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    assigneeId: string;
    assigneeName: string;
    sprintId: string;
    points: number;
    startDate: string;
    dueDate: string;
    labels: string[];
    order: number;
  }>,
): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) {
    const t = clampStr(patch.title, SCHEMA_LIMITS.TASK_TITLE_MAX);
    if (t) payload.title = t;
  }
  if (patch.description !== undefined) {
    const d = clampStr(patch.description, SCHEMA_LIMITS.TASK_DESC_MAX);
    payload.description = d ? d : deleteField();
  }
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.assigneeId !== undefined) {
    const a = clampStr(patch.assigneeId, 128);
    payload.assigneeId = a ? a : deleteField();
  }
  if (patch.assigneeName !== undefined) {
    const an = clampStr(patch.assigneeName, SCHEMA_LIMITS.USER_NAME_MAX);
    payload.assigneeName = an ? an : deleteField();
  }
  if (patch.sprintId !== undefined) {
    const s = clampStr(patch.sprintId, 128);
    payload.sprintId = s ? s : deleteField();
  }
  if (patch.points !== undefined) {
    payload.points = Math.max(0, Math.min(SCHEMA_LIMITS.TASK_POINTS_MAX, Math.round(patch.points)));
  }
  if (patch.startDate !== undefined) {
    const sd = clampStr(patch.startDate, 20);
    payload.startDate = sd ? sd : deleteField();
  }
  if (patch.dueDate !== undefined) {
    const dd = clampStr(patch.dueDate, 20);
    payload.dueDate = dd ? dd : deleteField();
  }
  if (patch.labels !== undefined) {
    payload.labels = cleanLabels(patch.labels);
  }
  if (patch.order !== undefined) {
    payload.order = patch.order;
  }

  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', taskId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTask(projectId: string, taskId: string): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Subtasks
export function subscribeSubtasks(
  projectId: string,
  taskId: string,
  onData: (subtasks: Subtask[]) => void,
): Unsubscribe {
  const path = `projects/${projectId}/tasks/${taskId}/subtasks`;
  const q = query(collection(db, 'projects', projectId, 'tasks', taskId, 'subtasks'), orderBy('createdAt', 'asc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subtask, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function addSubtask(projectId: string, taskId: string, uid: string, title: string): Promise<void> {
  const subId = genId('sub');
  const path = `projects/${projectId}/tasks/${taskId}/subtasks/${subId}`;
  const cleanTitle = clampStr(title, SCHEMA_LIMITS.SUBTASK_TITLE_MAX);
  if (!cleanTitle) return;

  try {
    await setDoc(doc(db, 'projects', projectId, 'tasks', taskId, 'subtasks', subId), {
      taskId,
      projectId,
      title: cleanTitle,
      completed: false,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleSubtask(projectId: string, taskId: string, subtaskId: string, completed: boolean): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}/subtasks/${subtaskId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', taskId, 'subtasks', subtaskId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSubtask(projectId: string, taskId: string, subtaskId: string): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}/subtasks/${subtaskId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'tasks', taskId, 'subtasks', subtaskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Comments
export function subscribeTaskComments(
  projectId: string,
  taskId: string,
  onData: (comments: TaskComment[]) => void,
): Unsubscribe {
  const path = `projects/${projectId}/tasks/${taskId}/comments`;
  const q = query(collection(db, 'projects', projectId, 'tasks', taskId, 'comments'), orderBy('createdAt', 'asc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskComment, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function addTaskComment(
  projectId: string,
  taskId: string,
  author: { uid: string; displayName: string; photoURL?: string },
  body: string,
): Promise<void> {
  const commentId = genId('cmt');
  const path = `projects/${projectId}/tasks/${taskId}/comments/${commentId}`;
  const cleanBody = clampStr(body, SCHEMA_LIMITS.COMMENT_BODY_MAX);
  if (!cleanBody) return;

  const payload: Record<string, unknown> = {
    taskId,
    projectId,
    authorId: author.uid,
    authorName: clampStr(author.displayName, SCHEMA_LIMITS.USER_NAME_MAX) || 'Member',
    body: cleanBody,
    createdAt: serverTimestamp(),
  };
  const cleanPhoto = cleanOptionalStr(author.photoURL, 500);
  if (cleanPhoto) payload.authorPhotoURL = cleanPhoto;

  try {
    await setDoc(doc(db, 'projects', projectId, 'tasks', taskId, 'comments', commentId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteTaskComment(projectId: string, taskId: string, commentId: string): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'tasks', taskId, 'comments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Explicit user-triggered sample workspace creation (<= 10 docs, guarded by sentinel)
export async function createSampleWorkspace(
  uid: string,
  displayName: string,
  photoURL?: string,
): Promise<string> {
  const today = new Date();
  const fmt = (offsetDays: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  const projectId = await createProject(uid, displayName, photoURL, {
    name: 'Core Platform Launch',
    key: 'CORE',
    description: 'Q4 infrastructure, API v2 rollout, and customer onboarding experience.',
    targetDate: fmt(28),
  });

  const activeSprintId = await createSprint(projectId, uid, {
    name: 'Sprint 14 — Foundation',
    goal: 'Complete authentication hardening, webhook delivery, and primary board interactions.',
    status: 'active',
    startDate: fmt(-4),
    endDate: fmt(10),
  });

  const nextSprintId = await createSprint(projectId, uid, {
    name: 'Sprint 15 — Polish & Beta',
    goal: 'Performance benchmarks, export pipelines, and customer beta feedback.',
    status: 'planned',
    startDate: fmt(11),
    endDate: fmt(25),
  });

  const sampleTasks: Array<Parameters<typeof createTask>[2]> = [
    {
      title: 'Finalize OAuth token rotation and session expiry handling',
      description: 'Ensure silent refresh handles 401 responses cleanly across concurrent requests.',
      status: 'done',
      priority: 'high',
      assigneeId: uid,
      assigneeName: displayName,
      sprintId: activeSprintId,
      points: 5,
      startDate: fmt(-4),
      dueDate: fmt(-1),
      labels: ['security', 'auth'],
    },
    {
      title: 'Implement real-time webhook retry queue with exponential backoff',
      description: 'Add dead-letter inspection and manual replay controls for failed endpoints.',
      status: 'in_progress',
      priority: 'urgent',
      assigneeId: uid,
      assigneeName: displayName,
      sprintId: activeSprintId,
      points: 8,
      startDate: fmt(-2),
      dueDate: fmt(3),
      labels: ['backend', 'api'],
    },
    {
      title: 'Audit workspace keyboard shortcuts and focus ring contrast',
      description: 'Verify WCAG AA contrast and arrow-key navigation across board and list views.',
      status: 'in_review',
      priority: 'medium',
      assigneeId: uid,
      assigneeName: displayName,
      sprintId: activeSprintId,
      points: 3,
      startDate: fmt(0),
      dueDate: fmt(5),
      labels: ['accessibility', 'ui'],
    },
    {
      title: 'Build CSV and JSON project report exporter',
      description: 'Allow leads to export filtered sprint tasks and point totals.',
      status: 'todo',
      priority: 'medium',
      sprintId: activeSprintId,
      points: 3,
      startDate: fmt(2),
      dueDate: fmt(8),
      labels: ['reporting'],
    },
    {
      title: 'Prepare production load-test script for 10k concurrent listeners',
      description: 'Benchmark read/write units and latency under simulated team collaboration.',
      status: 'backlog',
      priority: 'low',
      sprintId: nextSprintId,
      points: 5,
      startDate: fmt(11),
      dueDate: fmt(19),
      labels: ['performance'],
    },
  ];

  for (const t of sampleTasks) {
    await createTask(projectId, uid, t);
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      seededSample: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }

  return projectId;
}
