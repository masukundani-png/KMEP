import React from 'react';
import {
  BarChart3,
  CalendarRange,
  CheckSquare,
  FolderPlus,
  Kanban,
  Layers,
  List,
  LogOut,
  Moon,
  Settings,
  Sun,
  UserPlus,
  X,
} from 'lucide-react';
import type { GlobalNavMode, ProjectViewMode, UserProjectRef } from '../types/pm';
import { BrandMark } from './BrandMark';

interface SidebarProps {
  user: { uid: string; displayName: string; photoURL?: string; email?: string };
  projectRefs: UserProjectRef[];
  activeProjectId: string | null;
  globalMode: GlobalNavMode;
  projectView: ProjectViewMode;
  onSelectMyTasks: () => void;
  onSelectProject: (projectId: string) => void;
  onSelectProjectView: (view: ProjectViewMode) => void;
  onOpenNewProject: () => void;
  onOpenJoinInvite: () => void;
  onSignOut: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  user,
  projectRefs,
  activeProjectId,
  globalMode,
  projectView,
  onSelectMyTasks,
  onSelectProject,
  onSelectProjectView,
  onOpenNewProject,
  onOpenJoinInvite,
  onSignOut,
  darkMode,
  onToggleDark,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const activeProject = projectRefs.find((p) => p.projectId === activeProjectId) || null;

  const projectNavItems: Array<{ id: ProjectViewMode; label: string; icon: React.ReactNode }> = [
    { id: 'board', label: 'Board', icon: <Kanban className="w-4 h-4 shrink-0" /> },
    { id: 'list', label: 'List', icon: <List className="w-4 h-4 shrink-0" /> },
    { id: 'timeline', label: 'Timeline', icon: <CalendarRange className="w-4 h-4 shrink-0" /> },
    { id: 'sprints', label: 'Sprints', icon: <Layers className="w-4 h-4 shrink-0" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Team & Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const content = (
    <aside className="w-60 h-full bg-white dark:bg-[#080B12] border-r border-slate-200 dark:border-slate-800/80 flex flex-col justify-between select-none">
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Brand Row */}
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2 min-w-0">
            <BrandMark className="w-4 h-4 text-slate-900 dark:text-slate-100 shrink-0" />
            <span className="text-base font-semibold tracking-tight font-display text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
              KME Projects
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Global Views */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              onSelectMyTasks();
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap border ${
              globalMode === 'my_tasks'
                ? 'bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300'
                : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <CheckSquare className="w-4 h-4 shrink-0" />
            <span>My Tasks</span>
          </button>
        </div>

        {/* Active Project Views */}
        {activeProject && (
          <div className="space-y-1">
            <div className="px-2.5 pb-1 text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span className="truncate">{activeProject.name}</span>
              <span className="font-mono text-[11px] text-sky-600 dark:text-sky-400 shrink-0">
                {activeProject.key}
              </span>
            </div>
            {projectNavItems.map((item) => {
              const isActive = globalMode === 'project' && projectView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectProjectView(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap border ${
                    isActive
                      ? 'bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300'
                      : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Projects Switcher */}
        <div className="space-y-1.5">
          <div className="px-2.5 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Projects</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenJoinInvite}
                title="Join project via invite code"
                aria-label="Join project via invite code"
                className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenNewProject}
                title="Create new project"
                aria-label="Create new project"
                className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {projectRefs.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
              No projects yet.
            </p>
          ) : (
            <div className="space-y-0.5">
              {projectRefs.map((proj) => {
                const selected = proj.projectId === activeProjectId && globalMode === 'project';
                return (
                  <button
                    key={proj.projectId}
                    type="button"
                    onClick={() => {
                      onSelectProject(proj.projectId);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors cursor-pointer border ${
                      selected
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white font-medium border-slate-200 dark:border-slate-700'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <span className="truncate">{proj.name}</span>
                    <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                      {proj.key}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* User Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-md object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-7 h-7 rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 text-xs font-semibold flex items-center justify-center shrink-0">
              {user.displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.displayName}
            </div>
            {user.email && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                {user.email}
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          title="Sign out"
          aria-label="Sign out"
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-screen sticky top-0 shrink-0">{content}</div>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
