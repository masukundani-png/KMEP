import React, { useMemo } from 'react';
import {
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
  type ProjectMember,
  type Sprint,
  type Task,
  type TaskPriority,
} from '../types/pm';
import { CornerReticles } from './BrandMark';
import { PriorityIndicator, StatusIndicator } from './StatusPriorityIndicators';

interface AnalyticsViewProps {
  tasks: Task[];
  sprints: Sprint[];
  members: ProjectMember[];
  onSelectTask: (task: Task) => void;
}

export function AnalyticsView({ tasks, sprints, members, onSelectTask }: AnalyticsViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.status === 'done').length;
    const totalPoints = tasks.reduce((s, t) => s + (t.points || 0), 0);
    const completedPoints = tasks.filter((t) => t.status === 'done').reduce((s, t) => s + (t.points || 0), 0);
    const overdueTasks = tasks.filter((t) => Boolean(t.dueDate && t.dueDate < todayStr && t.status !== 'done'));
    const activeSprint = sprints.find((s) => s.status === 'active');
    const activeSprintTasks = activeSprint ? tasks.filter((t) => t.sprintId === activeSprint.id) : [];
    const activeSprintPts = activeSprintTasks.reduce((s, t) => s + (t.points || 0), 0);
    const activeSprintDonePts = activeSprintTasks
      .filter((t) => t.status === 'done')
      .reduce((s, t) => s + (t.points || 0), 0);
    const activeSprintPct = activeSprintPts > 0 ? Math.round((activeSprintDonePts / activeSprintPts) * 100) : 0;

    return {
      totalTasks,
      completedTasks,
      totalPoints,
      completedPoints,
      overdueTasks,
      activeSprint,
      activeSprintPct,
      completionPct: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    };
  }, [tasks, sprints, todayStr]);

  const workload = useMemo(() => {
    const map = new Map<string, { name: string; total: number; openPts: number; done: number }>();
    for (const m of members) {
      map.set(m.uid, { name: m.displayName, total: 0, openPts: 0, done: 0 });
    }
    map.set('__unassigned__', { name: 'Unassigned', total: 0, openPts: 0, done: 0 });

    for (const t of tasks) {
      const key = t.assigneeId && map.has(t.assigneeId) ? t.assigneeId : '__unassigned__';
      const entry = map.get(key)!;
      entry.total += 1;
      if (t.status === 'done') {
        entry.done += 1;
      } else {
        entry.openPts += t.points || 0;
      }
    }
    return Array.from(map.values()).filter((r) => r.total > 0 || r.name !== 'Unassigned');
  }, [tasks, members]);

  const priorities: TaskPriority[] = ['urgent', 'high', 'medium', 'low'];

  return (
    <div className="space-y-6">
      {/* 4-Column Hairline KPI Strip */}
      <div className="relative grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <CornerReticles />
        <div className="p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Completion Rate</div>
          <div className="text-2xl font-bold font-display font-mono tabular-nums">
            {metrics.completionPct}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {metrics.completedTasks} of {metrics.totalTasks} tasks done
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Story Points Delivered</div>
          <div className="text-2xl font-bold font-display font-mono tabular-nums">
            {metrics.completedPoints}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            of {metrics.totalPoints} total points
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Sprint Progress</div>
          <div className="text-2xl font-bold font-display font-mono tabular-nums">
            {metrics.activeSprint ? `${metrics.activeSprintPct}%` : '—'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {metrics.activeSprint ? metrics.activeSprint.name : 'No active sprint'}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Overdue Tasks</div>
          <div
            className={`text-2xl font-bold font-display font-mono tabular-nums ${
              metrics.overdueTasks.length > 0 ? 'text-red-600 dark:text-red-400' : ''
            }`}
          >
            {metrics.overdueTasks.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Past due date & open</div>
        </div>
      </div>

      {/* Distribution Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold font-display">Workflow Status Breakdown</h3>

          {tasks.length > 0 && (
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              {TASK_STATUS_ORDER.map((status) => {
                const count = tasks.filter((t) => t.status === status).length;
                if (count === 0) return null;
                const width = (count / tasks.length) * 100;
                return (
                  <div
                    key={status}
                    style={{ width: `${width}%` }}
                    className={TASK_STATUS_META[status].barClass}
                    title={`${TASK_STATUS_META[status].label}: ${count}`}
                  />
                );
              })}
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {TASK_STATUS_ORDER.map((status) => {
              const count = tasks.filter((t) => t.status === status).length;
              const pct = tasks.length > 0 ? Math.round((count / tasks.length) * 100) : 0;
              return (
                <div key={status} className="py-2.5 flex items-center justify-between text-sm">
                  <StatusIndicator status={status} />
                  <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    <span>{count}</span>
                    <span className="w-10 text-right text-slate-400">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Priority Breakdown */}
        <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold font-display">Priority Distribution</h3>
          <div className="space-y-3.5">
            {priorities.map((priority) => {
              const count = tasks.filter((t) => t.priority === priority).length;
              const pct = tasks.length > 0 ? Math.round((count / tasks.length) * 100) : 0;
              return (
                <div key={priority} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <PriorityIndicator priority={priority} />
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {count} tasks ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        priority === 'urgent'
                          ? 'bg-red-600'
                          : priority === 'high'
                          ? 'bg-amber-500'
                          : priority === 'medium'
                          ? 'bg-sky-500'
                          : 'bg-slate-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Team Workload & Overdue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold font-display">Team Workload</h3>
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="px-5 py-2.5 font-medium">Assignee</th>
                <th className="px-4 py-2.5 font-medium text-right">Tasks</th>
                <th className="px-4 py-2.5 font-medium text-right">Open Pts</th>
                <th className="px-5 py-2.5 font-medium text-right">Done</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {workload.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-400">
                    No workload data yet.
                  </td>
                </tr>
              ) : (
                workload.map((row) => (
                  <tr key={row.name} className="h-10">
                    <td className="px-5 py-2 font-medium">{row.name}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">{row.total}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-sky-600 dark:text-sky-400">
                      {row.openPts}
                    </td>
                    <td className="px-5 py-2 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                      {row.done}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold font-display">Overdue Items</h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {metrics.overdueTasks.length}
            </span>
          </div>
          {metrics.overdueTasks.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No overdue tasks. Everything is on schedule.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.overdueTasks.slice(0, 8).map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="w-full px-5 py-2.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {task.issueKey}
                    </span>
                    <span className="text-sm font-medium truncate">{task.title}</span>
                  </div>
                  <span className="font-mono text-xs text-red-600 dark:text-red-400 shrink-0 tabular-nums">
                    Due {task.dueDate}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
