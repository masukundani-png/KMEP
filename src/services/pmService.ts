// Dispatches every data call to Firestore, or to the in-memory store while in demo mode.
import * as real from './firestoreService';
import * as demo from './demoService';
import * as live from './supabaseService';
import { isDemo } from './demoMode';
import { liveMode } from '../lib/supabase';

type AnyFn = (...args: never[]) => unknown;
const pick = <K extends keyof typeof real>(name: K): (typeof real)[K] =>
  ((...args: unknown[]) => {
    // Demo (browser only) wins while it is on; otherwise Supabase when configured, else the original Firebase service.
    const impl = (isDemo() ? (demo as Record<string, unknown>)[name] : undefined)
      ?? (liveMode ? (live as Record<string, unknown>)[name] : undefined) ?? real[name];
    return (impl as (...a: unknown[]) => unknown)(...args);
  }) as unknown as (typeof real)[K];
void (null as unknown as AnyFn);

export const syncUserAccount = pick('syncUserAccount');
export const updateUserProfileTitle = pick('updateUserProfileTitle');
export const getUserProfile = pick('getUserProfile');
export const subscribeUserProjectRefs = pick('subscribeUserProjectRefs');
export const fetchProjectById = pick('fetchProjectById');
export const subscribeProject = pick('subscribeProject');
export const createProject = pick('createProject');
export const updateProjectDetails = pick('updateProjectDetails');
export const deleteProject = pick('deleteProject');
export const removeStaleProjectRef = pick('removeStaleProjectRef');
export const subscribeProjectMembers = pick('subscribeProjectMembers');
export const updateMemberRole = pick('updateMemberRole');
export const removeProjectMember = pick('removeProjectMember');
export const subscribeProjectInvites = pick('subscribeProjectInvites');
export const createProjectInvite = pick('createProjectInvite');
export const toggleProjectInvite = pick('toggleProjectInvite');
export const deleteProjectInvite = pick('deleteProjectInvite');
export const joinProjectByInviteCode = pick('joinProjectByInviteCode');
export const subscribeProjectSprints = pick('subscribeProjectSprints');
export const createSprint = pick('createSprint');
export const updateSprint = pick('updateSprint');
export const deleteSprint = pick('deleteSprint');
export const subscribeProjectTasks = pick('subscribeProjectTasks');
export const fetchUserTasksAcrossProjects = pick('fetchUserTasksAcrossProjects');
export const createTask = pick('createTask');
export const updateTask = pick('updateTask');
export const deleteTask = pick('deleteTask');
export const subscribeSubtasks = pick('subscribeSubtasks');
export const addSubtask = pick('addSubtask');
export const toggleSubtask = pick('toggleSubtask');
export const deleteSubtask = pick('deleteSubtask');
export const subscribeTaskComments = pick('subscribeTaskComments');
export const addTaskComment = pick('addTaskComment');
export const deleteTaskComment = pick('deleteTaskComment');
export const createSampleWorkspace = pick('createSampleWorkspace');
