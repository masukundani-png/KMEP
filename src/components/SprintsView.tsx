import React, { useState } from 'react';
import { CheckCircle2, Play, Plus, Trash2 } from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type Sprint,
  type SprintStatus,
  type Task,
} from '../types/pm';
import { PriorityIndicator, StatusIndicator } from './StatusPriorityIndicators';

interface SprintsViewProps {
  sprints: Sprint[];
  tasks: Task[];
  canEdit: boolean;
  isAdmin: boolean;
  onCreateSprint: (input: { name: string; goal: string; startDate: string; endDate: string }) => Promise<void>;
  onUpdateSprintStatus: (sprintId: string, status: SprintStatus) => Promise<void>;
  onDeleteSprint: (sprintId: string) => Promise<void>;
  onAssignTaskSprint: (taskId: string, sprintId: string) => Promise<void>;
  onSelectTask: (task: Task) => void;
}

export function SprintsView({
  sprints,
  tasks,
  canEdit,
  isAdmin,
  onCreateSprint,
  onUpdateSprintStatus,
  onDeleteSprint,
  onAssignTaskSprint,
  onSelectTask,
}: SprintsViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const twoWeeksLater = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  })();

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(twoWeeksLater);
  const [submitting, setSubmitting] = useState(false);

  const backlogTasks = tasks.filter((t) => !t.sprintId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreateSprint({
        name: name.trim(),
        goal: goal.trim(),
        startDate,
        endDate,
      });
      setName('');
      setGoal('');
      setCreating(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold font-display">Sprints & Cycles</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Organize backlog items into focused delivery windows and track point velocity.
          </p>
        </div>
        {canEdit && !creating && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Create Sprint</span>
          </button>
        )}
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Sprint Name
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.SPRINT_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sprint 16 — Billing"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Start Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                End Date
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Sprint Goal (optional)
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.SPRINT_GOAL_MAX}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="What outcome defines a successful sprint?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Sprint'}
            </button>
          </div>
        </form>
      )}

      {/* Sprint Sections */}
      {sprints.length === 0 ? (
        <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">No sprints created yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create your first sprint to group tasks into scheduled cycles.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sprints.map((sprint) => {
            const sprintTasks = tasks.filter((t) => t.sprintId === sprint.id);
            const totalPts = sprintTasks.reduce((s, t) => s + (t.points || 0), 0);
            const donePts = sprintTasks
              .filter((t) => t.status === 'done')
              .reduce((s, t) => s + (t.points || 0), 0);
            const pct = totalPts > 0 ? Math.round((donePts / totalPts) * 100) : 0;
            const canModifyThisSprint = sprint.status === 'completed' ? isAdmin : canEdit;

            return (
              <div
                key={sprint.id}
                className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-semibold font-display">{sprint.name}</h3>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        · {sprint.status === 'active' ? 'Active' : sprint.status === 'completed' ? 'Completed' : 'Planned'}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        · {sprint.startDate} to {sprint.endDate}
                      </span>
                    </div>
                    {sprint.goal && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{sprint.goal}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono text-xs tabular-nums">
                      <div className="text-slate-900 dark:text-slate-100 font-medium">
                        {donePts} / {totalPts} pts ({pct}%)
                      </div>
                      <div className="w-28 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
                        <div className="h-full bg-sky-600 dark:bg-sky-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    {canModifyThisSprint && sprint.status === 'planned' && (
                      <button
                        type="button"
                        onClick={() => onUpdateSprintStatus(sprint.id, 'active')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Sprint</span>
                      </button>
                    )}

                    {canModifyThisSprint && sprint.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onUpdateSprintStatus(sprint.id, 'completed')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Complete Sprint</span>
                      </button>
                    )}

                    {isAdmin && sprint.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => onUpdateSprintStatus(sprint.id, 'active')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        Reopen
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteSprint(sprint.id)}
                        title="Delete sprint"
                        aria-label="Delete sprint"
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {sprintTasks.length === 0 ? (
                  <div className="px-5 py-6 text-xs text-slate-400 dark:text-slate-500">
                    No tasks assigned to this sprint yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sprintTasks.map((task) => (
                      <div
                        key={task.id}
                        className="px-5 py-2.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          className="min-w-0 flex items-center gap-3 text-left flex-1 cursor-pointer"
                        >
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                            {task.issueKey}
                          </span>
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {task.title}
                          </span>
                        </button>
                        <div className="flex items-center gap-4 shrink-0">
                          <StatusIndicator status={task.status} />
                          <PriorityIndicator priority={task.priority} compact />
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums w-8 text-right">
                            {task.points}p
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onAssignTaskSprint(task.id, '')}
                              className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Unassigned Backlog */}
      <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold font-display">Unassigned Backlog</h3>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {backlogTasks.length} tasks
          </span>
        </div>
        {backlogTasks.length === 0 ? (
          <div className="px-5 py-6 text-xs text-slate-400 dark:text-slate-500">
            All tasks are currently assigned to a sprint.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {backlogTasks.map((task) => (
              <div key={task.id} className="px-5 py-2.5 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="min-w-0 flex items-center gap-3 text-left flex-1 cursor-pointer"
                >
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {task.issueKey}
                  </span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {task.title}
                  </span>
                </button>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusIndicator status={task.status} />
                  {canEdit && sprints.length > 0 && (
                    <select
                      aria-label={`Assign ${task.issueKey} to sprint`}
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          onAssignTaskSprint(task.id, e.target.value);
                          e.target.value = '';
                        }
                      }}
                      className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 cursor-pointer"
                    >
                      <option value="" disabled>
                        Move to sprint...
                      </option>
                      {sprints.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
