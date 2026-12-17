/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, Plus, Search, Sparkles, X } from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthLanding } from './components/AuthLanding';
import { BoardView } from './components/BoardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ListView } from './components/ListView';
import { MyTasksView } from './components/MyTasksView';
import { CreateProjectModal, CreateTaskModal, JoinInviteModal } from './components/ProjectModals';
import { ProjectSettingsView } from './components/ProjectSettingsView';
import { Sidebar } from './components/Sidebar';
import { SprintsView } from './components/SprintsView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TimelineView } from './components/TimelineView';
import {
  auth,
  describeAuthError,
  resendVerificationEmail,
  resetPassword,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
} from './lib/firebase';
import { demoUser, DEMO_UID, isDemo, setDemo } from './services/demoMode';
import { liveMode } from './lib/supabase';
import { getLiveUser, isLiveReady, onLiveChange, resetPasswordLive, signInLive, signOutLive } from './lib/liveAuth';
import { DEMO_ACCOUNTS, getUser as getSuiteUser, onSessionChange as onSuiteChange, signIn as suiteSignIn, signInDemo, signOut as suiteSignOut } from './lib/kmeSuite';
import { resetDemoData } from './services/demoService';
import {
  createProject,
  createSampleWorkspace,
  createSprint,
  createTask,
  deleteProject,
  deleteSprint,
  deleteTask,
  joinProjectByInviteCode,
  removeStaleProjectRef,
  subscribeProject,
  subscribeProjectMembers,
  subscribeProjectSprints,
  subscribeProjectTasks,
  subscribeUserProjectRefs,
  syncUserAccount,
  updateProjectDetails,
  updateSprint,
  updateTask,
} from './services/pmService';
import type {
  GlobalNavMode,
  Project,
  ProjectMember,
  ProjectViewMode,
  Sprint,
  Task,
  TaskPriority,
  TaskStatus,
  UserProjectRef,
} from './types/pm';

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cadence_theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('cadence_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    // Live mode: Supabase sign-in shared across the KME suite. Firebase is not used at all.
    if (liveMode) {
      const sync = () => { setUser(getLiveUser()); setAuthReady(isLiveReady()); };
      sync();
      return onLiveChange(sync);
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (isDemo()) return; // demo session is independent of Firebase auth
      setUser(nextUser);
      setAuthReady(true);
      // Security rules require a verified email, so don't write until verified.
      if (nextUser && nextUser.emailVerified) {
        try {
          await syncUserAccount(nextUser);
        } catch (err) {
          console.error('Account sync error:', err);
        }
      }
    });
    return unsub;
  }, []);

  // Workspace state
  const [projectRefs, setProjectRefs] = useState<UserProjectRef[]>([]);
  const [refsLoaded, setRefsLoaded] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [globalMode, setGlobalMode] = useState<GlobalNavMode>('project');
  const [projectView, setProjectView] = useState<ProjectViewMode>('board');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Active project data
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [pendingTaskToOpen, setPendingTaskToOpen] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [sprintFilter, setSprintFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');

  // Modals
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newTaskModalOpen, setNewTaskModalOpen] = useState(false);
  const [joinInviteModalOpen, setJoinInviteModalOpen] = useState(false);
  const [creatingSample, setCreatingSample] = useState(false);

  // Subscribe to user's project references
  useEffect(() => {
    if (!authReady || !user) {
      setProjectRefs([]);
      setRefsLoaded(false);
      setActiveProjectId(null);
      return;
    }
    const unsub = subscribeUserProjectRefs(user.uid, (refs) => {
      setProjectRefs(refs);
      setRefsLoaded(true);
      setActiveProjectId((current) => {
        if (current && refs.some((r) => r.projectId === current)) return current;
        return refs[0]?.projectId || null;
      });
      if (refs.length === 0) {
        setGlobalMode('my_tasks');
      }
    });
    return unsub;
  }, [authReady, user?.uid]);

  // Subscribe to active project details & subcollections
  useEffect(() => {
    if (!authReady || !user || !activeProjectId) {
      setActiveProject(null);
      setMembers([]);
      setSprints([]);
      setTasks([]);
      return;
    }

    const unsubProj = subscribeProject(activeProjectId, (proj) => {
      setActiveProject(proj);
      if (proj === null && user) {
        removeStaleProjectRef(user.uid, activeProjectId);
      }
    });
    const unsubMembers = subscribeProjectMembers(activeProjectId, setMembers);
    const unsubSprints = subscribeProjectSprints(activeProjectId, setSprints);
    const unsubTasks = subscribeProjectTasks(activeProjectId, setTasks);

    return () => {
      unsubProj();
      unsubMembers();
      unsubSprints();
      unsubTasks();
    };
  }, [authReady, user?.uid, activeProjectId]);

  useEffect(() => {
    if (pendingTaskToOpen && tasks.some((t) => t.id === pendingTaskToOpen)) {
      setSelectedTaskId(pendingTaskToOpen);
      setPendingTaskToOpen(null);
    }
  }, [pendingTaskToOpen, tasks]);

  const currentMember = useMemo(
    () => members.find((m) => m.uid === user?.uid) || null,
    [members, user?.uid],
  );
  const isOwner = Boolean(activeProject && user && activeProject.ownerId === user.uid);
  const isAdmin = Boolean(isOwner || currentMember?.role === 'owner' || currentMember?.role === 'admin');
  const canEdit = Boolean(isAdmin || currentMember?.role === 'member');

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) || null : null),
    [tasks, selectedTaskId],
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (q) {
        const matchesKey = t.issueKey.toLowerCase().includes(q);
        const matchesTitle = t.title.toLowerCase().includes(q);
        const matchesLabel = t.labels.some((l) => l.toLowerCase().includes(q));
        if (!matchesKey && !matchesTitle && !matchesLabel) return false;
      }
      if (sprintFilter === 'backlog' && t.sprintId) return false;
      if (sprintFilter !== 'all' && sprintFilter !== 'backlog' && t.sprintId !== sprintFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (assigneeFilter === 'unassigned' && t.assigneeId) return false;
      if (assigneeFilter !== 'all' && assigneeFilter !== 'unassigned' && t.assigneeId !== assigneeFilter) return false;
      return true;
    });
  }, [tasks, searchQuery, sprintFilter, priorityFilter, assigneeFilter]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || sprintFilter !== 'all' || priorityFilter !== 'all' || assigneeFilter !== 'all',
  );

  const runAuth = async (fn: () => Promise<void>) => {
    setAuthError(null);
    setAuthNotice(null);
    setSigningIn(true);
    try {
      await fn();
    } catch (err) {
      setAuthError(describeAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignIn = (email: string, password: string) => {
    if (liveMode) {
      return runAuth(async () => {
        const err = await signInLive(email, password);
        if (err) throw new Error(err);
      });
    }
    // KME suite demo accounts sign in to every KME app; anything else goes to Firebase.
    const isSuiteAccount = DEMO_ACCOUNTS.some((a) => a.email === email.trim().toLowerCase());
    if (isSuiteAccount) {
      if (suiteSignIn(email, password)) {
        setAuthError(null);
        return handleTryDemo(false);
      }
      setAuthError('That email and password do not match a demo account.');
      return Promise.resolve();
    }
    return runAuth(async () => {
      await signInWithEmail(email, password);
    });
  };

  const handleEmailSignUp = (name: string, email: string, password: string) =>
    runAuth(async () => {
      if (liveMode) throw new Error('Accounts are created by the Owner of the KME suite. Ask them to add you.');
      await signUpWithEmail(name, email, password);
    });

  const handleResetPassword = (email: string) =>
    runAuth(async () => {
      if (!email.trim()) throw new Error('Enter your email above first.');
      if (liveMode) await resetPasswordLive(email);
      else await resetPassword(email);
      setAuthNotice('Password reset email sent. Check your inbox.');
    });

  const handleResendVerification = async () => {
    setVerifyBusy(true);
    setAuthNotice(null);
    setAuthError(null);
    try {
      await resendVerificationEmail();
      setAuthNotice('Verification email sent.');
    } catch (err) {
      setAuthError(describeAuthError(err));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setVerifyBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await auth.currentUser?.reload();
      await auth.currentUser?.getIdToken(true);
      const fresh = auth.currentUser;
      if (fresh?.emailVerified) {
        setUser(null);
        setUser(fresh);
        await syncUserAccount(fresh);
      } else {
        setAuthNotice('Not verified yet. Open the link in the email, then try again.');
      }
    } catch (err) {
      setAuthError(describeAuthError(err));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleTryDemo = async (startSuiteSession = true) => {
    if (startSuiteSession && !getSuiteUser()) signInDemo();
    const suiteName = getSuiteUser()?.name ?? 'Demo User';
    resetDemoData();
    setDemo(true);
    setProjectRefs([]);
    setRefsLoaded(false);
    setActiveProjectId(null);
    setUser(demoUser);
    setAuthReady(true);
    try {
      const projId = await createSampleWorkspace(DEMO_UID, suiteName, undefined);
      setActiveProjectId(projId);
      setGlobalMode('project');
      setProjectView('board');
    } catch (err) {
      console.error('Demo seed error:', err);
    }
  };

  const handleSignOut = async () => {
    if (liveMode) {
      await signOutLive();
      setProjectRefs([]);
      setRefsLoaded(false);
      setActiveProjectId(null);
      return;
    }
    suiteSignOut();
    if (isDemo()) {
      setDemo(false);
      resetDemoData();
      setProjectRefs([]);
      setRefsLoaded(false);
      setActiveProjectId(null);
      setUser(null);
      return;
    }
    await signOutUser();
  };

  // One sign-in across KME apps: join an existing suite session, and leave when it ends elsewhere.
  useEffect(() => {
    if (liveMode) return; // live mode has its own shared sign-in (Supabase Auth)
    if (getSuiteUser() && !isDemo()) void handleTryDemo(false);
    return onSuiteChange(() => {
      if (!getSuiteUser() && isDemo()) {
        setDemo(false);
        resetDemoData();
        setProjectRefs([]);
        setRefsLoaded(false);
        setActiveProjectId(null);
        setUser(null);
      } else if (getSuiteUser() && !isDemo()) {
        void handleTryDemo(false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateSample = async () => {
    if (!user) return;
    setCreatingSample(true);
    try {
      const projId = await createSampleWorkspace(
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Workspace Lead',
        user.photoURL ?? undefined,
      );
      setActiveProjectId(projId);
      setGlobalMode('project');
      setProjectView('board');
    } finally {
      setCreatingSample(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#05070C] flex items-center justify-center bg-architectural-grid">
        <div className="text-sm font-mono text-slate-500 dark:text-slate-400">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthLanding
        onSignIn={handleEmailSignIn}
        onSignUp={handleEmailSignUp}
        onResetPassword={handleResetPassword}
        onTryDemo={() => handleTryDemo()}
        liveMode={liveMode}
        signingIn={signingIn}
        authError={authError}
        authNotice={authNotice}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#05070C] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6 bg-architectural-grid">
        <div className="w-full max-w-md bg-white dark:bg-[#0A0E17] border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
          <h1 className="text-xl font-bold font-display">Verify your email</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            We sent a verification link to <span className="font-semibold">{user.email}</span>. Open it, then
            come back and continue. Check spam if you don&apos;t see it.
          </p>
          {authError && <div role="alert" className="text-sm text-red-600 dark:text-red-400">{authError}</div>}
          {authNotice && <div role="status" className="text-sm text-emerald-600 dark:text-emerald-400">{authNotice}</div>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={verifyBusy}
              className="px-4 py-2 text-sm font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 disabled:opacity-60 cursor-pointer"
            >
              I&apos;ve verified
            </button>
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={verifyBusy}
              className="px-4 py-2 text-sm font-semibold rounded-md border border-slate-300 dark:border-slate-700 disabled:opacity-60 cursor-pointer"
            >
              Resend email
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const userSummary = {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || 'Member',
    photoURL: user.photoURL ?? undefined,
    email: user.email ?? undefined,
  };

  const viewLabelMap: Record<ProjectViewMode, string> = {
    board: 'Board',
    list: 'List',
    timeline: 'Timeline',
    sprints: 'Sprints',
    analytics: 'Analytics',
    settings: 'Team & Settings',
  };

  const showFilterToolbar =
    globalMode === 'project' &&
    activeProject &&
    (projectView === 'board' || projectView === 'list' || projectView === 'timeline');

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#05070C] text-slate-900 dark:text-slate-100 flex">
      <Sidebar
        user={userSummary}
        projectRefs={projectRefs}
        activeProjectId={activeProjectId}
        globalMode={globalMode}
        projectView={projectView}
        onSelectMyTasks={() => setGlobalMode('my_tasks')}
        onSelectProject={(projectId) => {
          setActiveProjectId(projectId);
          setGlobalMode('project');
        }}
        onSelectProjectView={(view) => {
          setGlobalMode('project');
          setProjectView(view);
        }}
        onOpenNewProject={() => setNewProjectModalOpen(true)}
        onOpenJoinInvite={() => setJoinInviteModalOpen(true)}
        onSignOut={handleSignOut}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col bg-architectural-grid">
        {isDemo() && (
          <div className="bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs px-4 py-1.5 flex items-center justify-between gap-3 border-b border-amber-300/60 dark:border-amber-800/60">
            <span>Demo mode: sample data stored only in this browser tab. Changes are lost on refresh.</span>
            <button type="button" onClick={handleSignOut} className="font-semibold underline cursor-pointer whitespace-nowrap">
              Exit demo
            </button>
          </div>
        )}
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/85 dark:bg-[#080B12]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline font-mono">/</span>
              {globalMode === 'my_tasks' ? (
                <span className="font-semibold font-display truncate">My Tasks</span>
              ) : activeProject ? (
                <>
                  <span className="font-semibold font-display truncate">{activeProject.name}</span>
                  <span className="text-slate-300 dark:text-slate-700 font-mono">/</span>
                  <span className="text-sky-600 dark:text-sky-400 whitespace-nowrap font-medium">
                    {viewLabelMap[projectView]}
                  </span>
                </>
              ) : (
                <span className="font-semibold font-display">Projects</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {globalMode === 'project' && activeProject && canEdit && (
              <button
                type="button"
                onClick={() => setNewTaskModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Task</span>
              </button>
            )}
            {globalMode === 'my_tasks' && (
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Project</span>
              </button>
            )}
          </div>
        </header>

        {/* Project view tabs (all views, always visible inside a project) */}
        {globalMode === 'project' && activeProject && (
          <nav
            aria-label="Project views"
            role="tablist"
            className="bg-white/80 dark:bg-[#080B12]/75 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 flex items-center gap-1 overflow-x-auto"
          >
            {(['board', 'list', 'timeline', 'sprints', 'analytics', 'settings'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={projectView === v}
                onClick={() => setProjectView(v)}
                className={`px-3 py-2.5 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                  projectView === v
                    ? 'border-sky-500 text-sky-700 dark:text-sky-300'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {viewLabelMap[v]}
              </button>
            ))}
          </nav>
        )}

        {/* Workspace Filter Toolbar */}
        {showFilterToolbar && (
          <div className="bg-white/80 dark:bg-[#080B12]/75 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search key, title, label..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#05070C] focus:outline-none focus:ring-1 focus:ring-sky-500 w-52"
                />
              </div>

              <select
                aria-label="Filter by sprint"
                value={sprintFilter}
                onChange={(e) => setSprintFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#05070C]"
              >
                <option value="all">All Sprints</option>
                <option value="backlog">Backlog Only</option>
                {sprints.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#05070C]"
              >
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                aria-label="Filter by assignee"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#05070C]"
              >
                <option value="all">All Assignees</option>
                <option value="unassigned">Unassigned</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSprintFilter('all');
                    setPriorityFilter('all');
                    setAssigneeFilter('all');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          {!refsLoaded ? (
            <div className="space-y-4">
              <div className="h-10 w-64 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
              <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/70 animate-pulse" />
            </div>
          ) : globalMode === 'my_tasks' ? (
            <MyTasksView
              uid={user.uid}
              projectRefs={projectRefs}
              onOpenTaskInProject={(projId, taskId) => {
                setActiveProjectId(projId);
                setGlobalMode('project');
                setProjectView('board');
                setPendingTaskToOpen(taskId);
              }}
              onCreateProject={() => setNewProjectModalOpen(true)}
              onCreateSampleWorkspace={handleCreateSample}
              creatingSample={creatingSample}
            />
          ) : !activeProject ? (
            <div className="max-w-lg mx-auto my-12 bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-8 text-center space-y-4">
              <h2 className="text-base font-semibold font-display">Select or create a project</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Choose a project from the sidebar or start a new workspace.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCreateSample}
                  disabled={creatingSample}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{creatingSample ? 'Loading...' : 'Load Sample Project'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewProjectModalOpen(true)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  New Project
                </button>
              </div>
            </div>
          ) : projectView === 'board' ? (
            <BoardView
              tasks={filteredTasks}
              sprints={sprints}
              canEdit={canEdit}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onMoveTaskStatus={async (taskId, status) => {
                await updateTask(activeProject.id, taskId, { status });
              }}
              onQuickCreateTask={async (status, title) => {
                await createTask(activeProject.id, user.uid, {
                  title,
                  status,
                  sprintId: sprintFilter !== 'all' && sprintFilter !== 'backlog' ? sprintFilter : undefined,
                });
              }}
            />
          ) : projectView === 'list' ? (
            <ListView
              tasks={filteredTasks}
              sprints={sprints}
              members={members}
              canEdit={canEdit}
              projectKey={activeProject.key}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onUpdateTask={(taskId, patch) => updateTask(activeProject.id, taskId, patch)}
              onBulkUpdateStatus={async (ids, status) => {
                await Promise.all(ids.map((id) => updateTask(activeProject.id, id, { status })));
              }}
              onBulkDelete={async (ids) => {
                await Promise.all(ids.map((id) => deleteTask(activeProject.id, id)));
              }}
            />
          ) : projectView === 'timeline' ? (
            <TimelineView
              tasks={filteredTasks}
              sprints={sprints}
              canEdit={canEdit}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onUpdateTaskDates={async (taskId, startDate, dueDate) => {
                await updateTask(activeProject.id, taskId, { startDate, dueDate });
              }}
            />
          ) : projectView === 'sprints' ? (
            <SprintsView
              sprints={sprints}
              tasks={tasks}
              canEdit={canEdit}
              isAdmin={isAdmin}
              onCreateSprint={async (input) => {
                await createSprint(activeProject.id, user.uid, input);
              }}
              onUpdateSprintStatus={async (sprintId, status) => {
                await updateSprint(activeProject.id, sprintId, { status });
              }}
              onDeleteSprint={(sprintId) => deleteSprint(activeProject.id, sprintId)}
              onAssignTaskSprint={(taskId, sprintId) => updateTask(activeProject.id, taskId, { sprintId })}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
            />
          ) : projectView === 'analytics' ? (
            <AnalyticsView
              tasks={tasks}
              sprints={sprints}
              members={members}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
            />
          ) : (
            <ProjectSettingsView
              project={activeProject}
              members={members}
              currentUserId={user.uid}
              isOwner={isOwner}
              isAdmin={isAdmin}
              onUpdateProject={(patch) => updateProjectDetails(activeProject.id, user.uid, patch)}
              onDeleteProject={async () => {
                await deleteProject(activeProject.id, user.uid);
                setActiveProjectId(null);
                setGlobalMode('my_tasks');
              }}
            />
          )}
        </main>
      </div>

      {/* Task Detail Drawer */}
      {activeProject && (
        <TaskDetailDrawer
          task={selectedTask}
          projectId={activeProject.id}
          members={members}
          sprints={sprints}
          currentUser={userSummary}
          canEdit={canEdit}
          canDelete={Boolean(selectedTask && (isAdmin || selectedTask.createdBy === user.uid))}
          isAdmin={isAdmin}
          onClose={() => setSelectedTaskId(null)}
          onUpdateTask={(taskId, patch) => updateTask(activeProject.id, taskId, patch)}
          onDeleteTask={(taskId) => deleteTask(activeProject.id, taskId)}
        />
      )}

      {/* Modals */}
      <CreateProjectModal
        open={newProjectModalOpen}
        onClose={() => setNewProjectModalOpen(false)}
        onSubmit={async (data) => {
          const projId = await createProject(user.uid, userSummary.displayName, userSummary.photoURL, data);
          setActiveProjectId(projId);
          setGlobalMode('project');
          setProjectView('board');
        }}
      />

      {activeProject && (
        <CreateTaskModal
          open={newTaskModalOpen}
          members={members}
          sprints={sprints}
          onClose={() => setNewTaskModalOpen(false)}
          onSubmit={async (data) => {
            await createTask(activeProject.id, user.uid, data);
          }}
        />
      )}

      <JoinInviteModal
        open={joinInviteModalOpen}
        onClose={() => setJoinInviteModalOpen(false)}
        onJoin={async (code) => {
          const projId = await joinProjectByInviteCode(
            code,
            user.uid,
            userSummary.displayName,
            userSummary.photoURL,
          );
          setActiveProjectId(projId);
          setGlobalMode('project');
          setProjectView('board');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
