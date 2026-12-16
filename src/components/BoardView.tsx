import React, { useState } from 'react';
import { Calendar, Plus } from 'lucide-react';
import {
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
  type Sprint,
  type Task,
  type TaskStatus,
} from '../types/pm';
import { PriorityIndicator, StatusIndicator } from './StatusPriorityIndicators';

interface BoardViewProps {
  tasks: Task[];
  sprints: Sprint[];
  canEdit: boolean;
  onSelectTask: (task: Task) => void;
  onMoveTaskStatus: (taskId: string, newStatus: TaskStatus) => Promise<void>;
  onQuickCreateTask: (status: TaskStatus, title: string) => Promise<void>;
}

export function BoardView({
  tasks,
  sprints,
  canEdit,
  onSelectTask,
  onMoveTaskStatus,
  onQuickCreateTask,
}: BoardViewProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
  const [addingColumn, setAddingColumn] = useState<TaskStatus | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);

  const sprintMap = new Map(sprints.map((s) => [s.id, s]));
  const todayStr = new Date().toISOString().slice(0, 10);

  const handleDrop = async (status: TaskStatus) => {
    setDragOverColumn(null);
    if (!draggedTaskId || !canEdit) return;
    const target = tasks.find((t) => t.id === draggedTaskId);
    setDraggedTaskId(null);
    if (!target || target.status === status) return;
    await onMoveTaskStatus(target.id, status);
  };

  const handleQuickSubmit = async (e: React.FormEvent, status: TaskStatus) => {
    e.preventDefault();
    const clean = quickTitle.trim();
    if (!clean || !canEdit) return;
    setSavingQuick(true);
    try {
      await onQuickCreateTask(status, clean);
      setQuickTitle('');
      setAddingColumn(null);
    } finally {
      setSavingQuick(false);
    }
  };

  return (
    <div className="h-full overflow-x-auto pb-4">
      <div className="grid grid-cols-5 gap-4 min-w-[1160px] items-start">
        {TASK_STATUS_ORDER.map((status) => {
          const colTasks = tasks.filter((t) => t.status === status);
          const colPoints = colTasks.reduce((sum, t) => sum + (t.points || 0), 0);
          const isDropTarget = dragOverColumn === status;

          return (
            <div
              key={status}
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                setDragOverColumn(status);
              }}
              onDragLeave={() => {
                if (dragOverColumn === status) setDragOverColumn(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(status);
              }}
              className={`rounded-lg border transition-colors p-3 flex flex-col gap-3 min-h-[440px] relative overflow-hidden ${
                isDropTarget
                  ? 'border-sky-500 bg-sky-500/10'
                  : 'border-slate-200 dark:border-slate-800/80 bg-white/75 dark:bg-[#080B12]/90 backdrop-blur-sm'
              }`}
            >
              <div className={`absolute top-0 inset-x-0 h-0.5 ${TASK_STATUS_META[status].barClass}`} />

              {/* Column Header */}
              <div className="flex items-center justify-between px-1 pt-1">
                <StatusIndicator status={status} />
                <div className="flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{colTasks.length}</span>
                  <span aria-hidden="true">/</span>
                  <span>{colPoints} pts</span>
                </div>
              </div>

              {/* Cards */}
              <div className="space-y-2.5 flex-1">
                {colTasks.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-600 font-mono">
                    No tasks in {TASK_STATUS_META[status].label}
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const sprint = task.sprintId ? sprintMap.get(task.sprintId) : undefined;
                    const isOverdue = Boolean(task.dueDate && task.dueDate < todayStr && task.status !== 'done');
                    return (
                      <div
                        key={task.id}
                        draggable={canEdit}
                        onDragStart={() => setDraggedTaskId(task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverColumn(null);
                        }}
                        onClick={() => onSelectTask(task)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectTask(task);
                          }
                        }}
                        className={`group bg-white dark:bg-[#0D121D] border border-slate-200 dark:border-slate-800 hover:border-sky-400/70 dark:hover:border-sky-500/50 rounded-md p-3.5 space-y-2.5 cursor-pointer transition-colors text-left ${
                          draggedTaskId === task.id ? 'opacity-50' : ''
                        }`}
                      >
                        {/* Top metadata line: zero pills */}
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono text-slate-600 dark:text-slate-400 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                            {task.issueKey}
                          </span>
                          <PriorityIndicator priority={task.priority} />
                        </div>

                        {/* Title */}
                        <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                          {task.title}
                        </h3>

                        {/* Labels as clean unboxed text */}
                        {task.labels && task.labels.length > 0 && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {task.labels.join(' / ')}
                          </div>
                        )}

                        {/* Bottom metadata line */}
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-2 min-w-0">
                            {task.dueDate && (
                              <span
                                className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums shrink-0 ${
                                  isOverdue ? 'text-red-600 dark:text-red-400 font-medium' : ''
                                }`}
                              >
                                <Calendar className="w-3 h-3" />
                                <span>{task.dueDate.slice(5)}</span>
                              </span>
                            )}
                            {sprint && (
                              <span className="text-[11px] truncate text-slate-400 dark:text-slate-500">
                                {sprint.name}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-[11px] tabular-nums">{task.points}p</span>
                            {task.assigneeName && (
                              <span
                                title={task.assigneeName}
                                className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-sky-300 text-[10px] font-semibold font-mono flex items-center justify-center border border-slate-300/60 dark:border-slate-700"
                              >
                                {task.assigneeName.charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Quick-Add Form */}
              {canEdit && (
                addingColumn === status ? (
                  <form onSubmit={(e) => handleQuickSubmit(e, status)} className="space-y-2">
                    <input
                      type="text"
                      autoFocus
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder="Task title..."
                      className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#05070C] focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={savingQuick}
                        className="px-3 py-1.5 text-xs font-semibold rounded bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingColumn(null);
                          setQuickTitle('');
                        }}
                        className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingColumn(status);
                      setQuickTitle('');
                    }}
                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add task</span>
                  </button>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
