import React, { useEffect, useState } from 'react';
import { Calendar, CheckSquare, FolderPlus, Sparkles } from 'lucide-react';
import { fetchUserTasksAcrossProjects } from '../services/pmService';
import type { Task, UserProjectRef } from '../types/pm';
import { PriorityIndicator, StatusIndicator } from './StatusPriorityIndicators';

interface MyTasksViewProps {
  uid: string;
  projectRefs: UserProjectRef[];
  onOpenTaskInProject: (projectId: string, taskId: string) => void;
  onCreateProject: () => void;
  onCreateSampleWorkspace: () => Promise<void>;
  creatingSample: boolean;
}

type AssignedTask = Task & { projectName: string; projectKey: string };

export function MyTasksView({
  uid,
  projectRefs,
  onOpenTaskInProject,
  onCreateProject,
  onCreateSampleWorkspace,
  creatingSample,
}: MyTasksViewProps) {
  const [tasks, setTasks] = useState<AssignedTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (projectRefs.length === 0) {
        setTasks([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await fetchUserTasksAcrossProjects(uid, projectRefs);
        if (active) setTasks(res);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [uid, projectRefs]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const overdueTasks = openTasks.filter((t) => Boolean(t.dueDate && t.dueDate < todayStr));
  const upcomingTasks = openTasks.filter((t) => !t.dueDate || t.dueDate >= todayStr);
  const completedTasks = tasks.filter((t) => t.status === 'done');

  if (projectRefs.length === 0) {
    return (
      <div className="max-w-2xl mx-auto my-12 relative bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-8 text-center space-y-5">
        <div className="w-11 h-11 rounded-lg bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto">
          <CheckSquare className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold font-display">Welcome to KME Projects</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Create your first project workspace from scratch, or load a pre-populated sample project with sprints and tasks to explore immediately.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onCreateSampleWorkspace}
            disabled={creatingSample}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{creatingSample ? 'Setting up sample...' : 'Load Sample Project'}</span>
          </button>
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Create Blank Project</span>
          </button>
        </div>
      </div>
    );
  }

  const renderSection = (title: string, items: AssignedTask[], highlightOverdue = false) => (
    <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h3 className={`text-sm font-semibold font-display ${highlightOverdue && items.length > 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
          {title}
        </h3>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <div className="px-5 py-6 text-xs text-slate-400 dark:text-slate-500">
          Nothing in this section.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => onOpenTaskInProject(task.projectId, task.id)}
              className="w-full px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left cursor-pointer"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{task.issueKey}</span>
                  <span aria-hidden="true">·</span>
                  <span>{task.projectName}</span>
                </div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {task.title}
                </div>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <StatusIndicator status={task.status} />
                <PriorityIndicator priority={task.priority} compact />
                {task.dueDate && (
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-xs tabular-nums ${
                      highlightOverdue ? 'text-red-600 dark:text-red-400 font-medium' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{task.dueDate}</span>
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display">My Tasks</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tasks assigned to you across your active projects.
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>{openTasks.length} open</span>
          <span aria-hidden="true">·</span>
          <span>{completedTasks.length} completed</span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {overdueTasks.length > 0 && renderSection('Overdue', overdueTasks, true)}
          {renderSection('Active & Upcoming', upcomingTasks)}
          {completedTasks.length > 0 && renderSection('Completed', completedTasks)}
        </div>
      )}
    </div>
  );
}
