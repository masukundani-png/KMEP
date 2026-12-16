import type { Timestamp } from 'firebase/firestore';

export const SCHEMA_LIMITS = {
  USER_NAME_MAX: 80,
  JOB_TITLE_MAX: 80,
  PROJECT_NAME_MAX: 100,
  PROJECT_KEY_MIN: 2,
  PROJECT_KEY_MAX: 8,
  PROJECT_KEY_PATTERN: /^[A-Z0-9]+$/,
  PROJECT_DESC_MAX: 1000,
  SPRINT_NAME_MAX: 80,
  SPRINT_GOAL_MAX: 500,
  TASK_TITLE_MAX: 180,
  TASK_DESC_MAX: 5000,
  TASK_LABELS_MAX: 6,
  TASK_LABEL_MAX: 32,
  TASK_POINTS_MAX: 100,
  SUBTASK_TITLE_MAX: 160,
  COMMENT_BODY_MAX: 2000,
} as const;

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';
export type SprintStatus = 'planned' | 'active' | 'completed';
export type MemberRole = 'owner' | 'admin' | 'member' | 'viewer';
export type ProjectStatus = 'active' | 'archived';

export type ProjectViewMode = 'board' | 'list' | 'timeline' | 'sprints' | 'analytics' | 'settings';
export type GlobalNavMode = 'my_tasks' | 'project';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  jobTitle?: string;
  updatedAt?: Timestamp;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  seededSample: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserProjectRef {
  projectId: string;
  name: string;
  key: string;
  role: MemberRole;
  status: ProjectStatus;
  addedAt?: Timestamp;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description?: string;
  ownerId: string;
  status: ProjectStatus;
  targetDate?: string;
  taskCounter: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProjectMember {
  uid: string;
  projectId: string;
  role: MemberRole;
  displayName: string;
  photoURL?: string;
  inviteId?: string;
  joinedAt?: Timestamp;
}

export interface ProjectInvite {
  id: string;
  projectId: string;
  projectName: string;
  projectKey: string;
  role: Exclude<MemberRole, 'owner'>;
  createdBy: string;
  active: boolean;
  createdAt?: Timestamp;
}

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal?: string;
  status: SprintStatus;
  startDate: string;
  endDate: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Task {
  id: string;
  projectId: string;
  issueKey: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId?: string;
  assigneeName?: string;
  sprintId?: string;
  points: number;
  startDate?: string;
  dueDate?: string;
  labels: string[];
  order: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Subtask {
  id: string;
  taskId: string;
  projectId: string;
  title: string;
  completed: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TaskComment {
  id: string;
  taskId: string;
  projectId: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  body: string;
  createdAt?: Timestamp;
}

export const TASK_STATUS_ORDER: TaskStatus[] = ['backlog', 'todo', 'in_progress', 'in_review', 'done'];

export const TASK_STATUS_META: Record<TaskStatus, { label: string; colorClass: string; barClass: string }> = {
  backlog: {
    label: 'Backlog',
    colorClass: 'text-slate-500 dark:text-slate-400',
    barClass: 'bg-slate-400 dark:bg-slate-600',
  },
  todo: {
    label: 'To Do',
    colorClass: 'text-slate-700 dark:text-slate-200',
    barClass: 'bg-slate-600 dark:bg-slate-400',
  },
  in_progress: {
    label: 'In Progress',
    colorClass: 'text-sky-600 dark:text-sky-400',
    barClass: 'bg-sky-600 dark:bg-sky-500',
  },
  in_review: {
    label: 'In Review',
    colorClass: 'text-amber-600 dark:text-amber-400',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  done: {
    label: 'Done',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
};

export const TASK_PRIORITY_META: Record<TaskPriority, { label: string; rank: number; colorClass: string }> = {
  urgent: { label: 'Urgent', rank: 4, colorClass: 'text-red-600 dark:text-red-400' },
  high: { label: 'High', rank: 3, colorClass: 'text-amber-600 dark:text-amber-400' },
  medium: { label: 'Medium', rank: 2, colorClass: 'text-sky-600 dark:text-sky-400' },
  low: { label: 'Low', rank: 1, colorClass: 'text-slate-500 dark:text-slate-400' },
};
