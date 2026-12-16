import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Trash2 } from 'lucide-react';
import {
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
  type ProjectMember,
  type Sprint,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../types/pm';
import { PriorityIndicator, StatusIndicator } from './StatusPriorityIndicators';

interface ListViewProps {
  tasks: Task[];
  sprints: Sprint[];
  members: ProjectMember[];
  canEdit: boolean;
  projectKey: string;
  onSelectTask: (task: Task) => void;
  onUpdateTask: (taskId: string, patch: Partial<Task>) => Promise<void>;
  onBulkUpdateStatus: (taskIds: string[], status: TaskStatus) => Promise<void>;
  onBulkDelete: (taskIds: string[]) => Promise<void>;
}

type SortField = 'issueKey' | 'title' | 'status' | 'priority' | 'points' | 'dueDate';

export function ListView({
  tasks,
  sprints,
  members,
  canEdit,
  projectKey,
  onSelectTask,
  onUpdateTask,
  onBulkUpdateStatus,
  onBulkDelete,
}: ListViewProps) {
  const [sortField, setSortField] = useState<SortField>('issueKey');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const sprintMap = useMemo(() => new Map(sprints.map((s) => [s.id, s])), [sprints]);
  const todayStr = new Date().toISOString().slice(0, 10);

  const sortedTasks = useMemo(() => {
    const copy = [...tasks];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'issueKey': {
          const numA = parseInt(a.issueKey.split('-')[1] || '0', 10);
          const numB = parseInt(b.issueKey.split('-')[1] || '0', 10);
          cmp = numA - numB;
          break;
        }
        case 'title':
          cmp = a.title.localeCompare(b.title);
          break;
        case 'status':
          cmp = TASK_STATUS_ORDER.indexOf(a.status) - TASK_STATUS_ORDER.indexOf(b.status);
          break;
        case 'priority':
          cmp = TASK_PRIORITY_META[a.priority].rank - TASK_PRIORITY_META[b.priority].rank;
          break;
        case 'points':
          cmp = (a.points || 0) - (b.points || 0);
          break;
        case 'dueDate':
          cmp = (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [tasks, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === sortedTasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(sortedTasks.map((t) => t.id));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExportCsv = () => {
    const headers = ['Key', 'Title', 'Status', 'Priority', 'Assignee', 'Sprint', 'Points', 'Start Date', 'Due Date', 'Labels'];
    const rows = sortedTasks.map((t) => [
      t.issueKey,
      `"${(t.title || '').replace(/"/g, '""')}"`,
      TASK_STATUS_META[t.status].label,
      TASK_PRIORITY_META[t.priority].label,
      `"${(t.assigneeName || 'Unassigned').replace(/"/g, '""')}"`,
      `"${(t.sprintId ? sprintMap.get(t.sprintId)?.name || '' : 'Backlog').replace(/"/g, '""')}"`,
      String(t.points ?? 0),
      t.startDate || '',
      t.dueDate || '',
      `"${(t.labels || []).join(', ')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${projectKey.toLowerCase()}-tasks.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">{sortedTasks.length} tasks</span>
          {selectedIds.length > 0 && canEdit && (
            <div className="flex items-center gap-2 pl-3 border-l border-slate-200 dark:border-slate-700">
              <span className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                {selectedIds.length} selected
              </span>
              <select
                aria-label="Bulk change status"
                defaultValue=""
                onChange={async (e) => {
                  const val = e.target.value as TaskStatus;
                  if (!val) return;
                  await onBulkUpdateStatus(selectedIds, val);
                  setSelectedIds([]);
                  e.target.value = '';
                }}
                className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="" disabled>
                  Move to...
                </option>
                {TASK_STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_META[s].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={async () => {
                  await onBulkDelete(selectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#080B12] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* High-density Table */}
      <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[900px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0B0F1A]">
              {canEdit && (
                <th className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={sortedTasks.length > 0 && selectedIds.length === sortedTasks.length}
                    onChange={toggleSelectAll}
                    aria-label="Select all tasks"
                    className="rounded border-slate-300 dark:border-slate-700"
                  />
                </th>
              )}
              <th className="px-3 py-2.5 w-24">
                <button type="button" onClick={() => toggleSort('issueKey')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer">
                  <span>Key</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="px-3 py-2.5">
                <button type="button" onClick={() => toggleSort('title')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer">
                  <span>Title</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 w-36">
                <button type="button" onClick={() => toggleSort('status')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer">
                  <span>Status</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 w-28">
                <button type="button" onClick={() => toggleSort('priority')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer">
                  <span>Priority</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 w-36">Sprint</th>
              <th className="px-3 py-2.5 w-36">Assignee</th>
              <th className="px-3 py-2.5 w-20 text-right">
                <button type="button" onClick={() => toggleSort('points')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer">
                  <span>Pts</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 w-28 text-right">
                <button type="button" onClick={() => toggleSort('dueDate')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer">
                  <span>Due</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {sortedTasks.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 9 : 8} className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No tasks match your current filters.
                </td>
              </tr>
            ) : (
              sortedTasks.map((task) => {
                const sprintName = task.sprintId ? sprintMap.get(task.sprintId)?.name || 'Sprint' : 'Backlog';
                const isOverdue = Boolean(task.dueDate && task.dueDate < todayStr && task.status !== 'done');
                return (
                  <tr
                    key={task.id}
                    className="h-10 hover:bg-slate-50/90 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    {canEdit && (
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(task.id)}
                          onChange={() => toggleRow(task.id)}
                          aria-label={`Select ${task.issueKey}`}
                          className="rounded border-slate-300 dark:border-slate-700"
                        />
                      </td>
                    )}
                    <td className="px-3 py-2 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {task.issueKey}
                    </td>
                    <td className="px-3 py-2 max-w-xs">
                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400 truncate block w-full cursor-pointer"
                      >
                        {task.title}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <select
                          aria-label={`Status for ${task.issueKey}`}
                          value={task.status}
                          onChange={(e) => onUpdateTask(task.id, { status: e.target.value as TaskStatus })}
                          className="text-xs bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 rounded px-1.5 py-1 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          {TASK_STATUS_ORDER.map((s) => (
                            <option key={s} value={s} className="bg-white dark:bg-slate-900">
                              {TASK_STATUS_META[s].label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <StatusIndicator status={task.status} />
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <select
                          aria-label={`Priority for ${task.issueKey}`}
                          value={task.priority}
                          onChange={(e) => onUpdateTask(task.id, { priority: e.target.value as TaskPriority })}
                          className={`text-xs bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 rounded px-1.5 py-1 font-medium cursor-pointer ${TASK_PRIORITY_META[task.priority].colorClass}`}
                        >
                          <option value="urgent" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Urgent</option>
                          <option value="high" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">High</option>
                          <option value="medium" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Medium</option>
                          <option value="low" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Low</option>
                        </select>
                      ) : (
                        <PriorityIndicator priority={task.priority} />
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                      {sprintName}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                      {canEdit ? (
                        <select
                          aria-label={`Assignee for ${task.issueKey}`}
                          value={task.assigneeId || ''}
                          onChange={(e) => {
                            const uid = e.target.value;
                            const member = members.find((m) => m.uid === uid);
                            onUpdateTask(task.id, {
                              assigneeId: uid,
                              assigneeName: member?.displayName || '',
                            });
                          }}
                          className="text-xs bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 rounded px-1.5 py-1 max-w-[130px] truncate cursor-pointer"
                        >
                          <option value="" className="bg-white dark:bg-slate-900">Unassigned</option>
                          {members.map((m) => (
                            <option key={m.uid} value={m.uid} className="bg-white dark:bg-slate-900">
                              {m.displayName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{task.assigneeName || 'Unassigned'}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {task.points}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                        isOverdue ? 'text-red-600 dark:text-red-400 font-medium' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {task.dueDate || '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
