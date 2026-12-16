import React, { useMemo, useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { TASK_STATUS_META, type Sprint, type Task } from '../types/pm';

interface TimelineViewProps {
  tasks: Task[];
  sprints: Sprint[];
  canEdit: boolean;
  onSelectTask: (task: Task) => void;
  onUpdateTaskDates: (taskId: string, startDate: string, dueDate: string) => Promise<void>;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffDays(startStr: string, endStr: string): number {
  const a = new Date(`${startStr}T00:00:00Z`).getTime();
  const b = new Date(`${endStr}T00:00:00Z`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function TimelineView({
  tasks,
  sprints,
  canEdit,
  onSelectTask,
  onUpdateTaskDates,
}: TimelineViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [spanDays, setSpanDays] = useState<14 | 28 | 56>(28);
  const [windowStart, setWindowStart] = useState<string>(() => addDays(todayStr, -7));

  const windowEnd = useMemo(() => addDays(windowStart, spanDays - 1), [windowStart, spanDays]);

  const dayColumns = useMemo(() => {
    const cols: Array<{ date: string; dayNum: string; weekday: string; isToday: boolean; isWeekend: boolean }> = [];
    for (let i = 0; i < spanDays; i++) {
      const dateStr = addDays(windowStart, i);
      const d = new Date(`${dateStr}T00:00:00Z`);
      const dayOfWeek = d.getUTCDay();
      cols.push({
        date: dateStr,
        dayNum: dateStr.slice(8, 10),
        weekday: d.toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' }),
        isToday: dateStr === todayStr,
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      });
    }
    return cols;
  }, [windowStart, spanDays, todayStr]);

  const scheduledTasks = useMemo(
    () => tasks.filter((t) => Boolean(t.startDate || t.dueDate)),
    [tasks],
  );
  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => !t.startDate && !t.dueDate),
    [tasks],
  );

  const computeBar = (startStr: string, endStr: string) => {
    const clampedStart = startStr < windowStart ? windowStart : startStr;
    const clampedEnd = endStr > windowEnd ? windowEnd : endStr;
    if (clampedEnd < windowStart || clampedStart > windowEnd) return null;
    const leftPct = (diffDays(windowStart, clampedStart) / spanDays) * 100;
    const widthDays = Math.max(1, diffDays(clampedStart, clampedEnd) + 1);
    const widthPct = (widthDays / spanDays) * 100;
    return { leftPct, widthPct };
  };

  const todayOffset = diffDays(windowStart, todayStr);
  const showTodayLine = todayOffset >= 0 && todayOffset < spanDays;

  return (
    <div className="space-y-6">
      {/* Timeline Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWindowStart(addDays(windowStart, -7))}
            aria-label="Previous week"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWindowStart(addDays(todayStr, -7))}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setWindowStart(addDays(windowStart, 7))}
            aria-label="Next week"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="ml-2 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            {windowStart} — {windowEnd}
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#080B12] border border-slate-200/70 dark:border-slate-800 rounded-md">
          {([14, 28, 56] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setSpanDays(days)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                spanDays === days
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-sky-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {days === 14 ? '2 Weeks' : days === 28 ? '4 Weeks' : '8 Weeks'}
            </button>
          ))}
        </div>
      </div>

      {/* Gantt Grid */}
      <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-x-auto">
        <div className="min-w-[960px]">
          {/* Sprint Bands */}
          {sprints.length > 0 && (
            <div className="grid grid-cols-12 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F1A]">
              <div className="col-span-3 px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                Sprints
              </div>
              <div className="col-span-9 relative h-8">
                {sprints.map((sp) => {
                  const bar = computeBar(sp.startDate, sp.endDate);
                  if (!bar) return null;
                  return (
                    <div
                      key={sp.id}
                      style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                      className={`absolute top-1.5 bottom-1.5 rounded px-2 flex items-center text-[11px] font-medium truncate border ${
                        sp.status === 'active'
                          ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-200 dark:border-sky-500/40 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                      title={`${sp.name} (${sp.startDate} to ${sp.endDate})`}
                    >
                      <span className="truncate">{sp.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Day Ruler */}
          <div className="grid grid-cols-12 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <div className="col-span-3 px-4 py-2 font-sans font-medium border-r border-slate-200 dark:border-slate-800">
              Scheduled Tasks
            </div>
            <div
              className="col-span-9 grid"
              style={{ gridTemplateColumns: `repeat(${spanDays}, minmax(0, 1fr))` }}
            >
              {dayColumns.map((col) => (
                <div
                  key={col.date}
                  className={`py-1.5 text-center border-r border-slate-100 dark:border-slate-800/70 last:border-r-0 ${
                    col.isToday
                      ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                      : col.isWeekend
                      ? 'bg-slate-50/80 dark:bg-[#05070C]/50'
                      : ''
                  }`}
                >
                  {spanDays <= 28 ? col.dayNum : col.dayNum === '01' || Number(col.dayNum) % 5 === 0 ? col.dayNum : ''}
                </div>
              ))}
            </div>
          </div>

          {/* Task Rows */}
          {scheduledTasks.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No tasks have start or due dates yet. Schedule a task below or inside its detail drawer.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {scheduledTasks.map((task) => {
                const start = task.startDate || task.dueDate || todayStr;
                const end = task.dueDate && task.dueDate >= start ? task.dueDate : start;
                const bar = computeBar(start, end);
                const statusMeta = TASK_STATUS_META[task.status];

                return (
                  <div key={task.id} className="grid grid-cols-12 items-center hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <button
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="col-span-3 px-4 py-2.5 text-left border-r border-slate-200 dark:border-slate-800 min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{task.issueKey}</span>
                        <span aria-hidden="true">·</span>
                        <span>{statusMeta.label}</span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        {task.title}
                      </div>
                    </button>

                    <div className="col-span-9 relative h-12 flex items-center">
                      {showTodayLine && (
                        <div
                          style={{ left: `${((todayOffset + 0.5) / spanDays) * 100}%` }}
                          className="absolute top-0 bottom-0 w-px bg-sky-500/75 pointer-events-none"
                        />
                      )}

                      {bar ? (
                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                          title={`${task.issueKey}: ${start} to ${end}`}
                          className={`absolute h-7 rounded-md px-2.5 flex items-center justify-between gap-2 text-xs font-medium text-white transition-opacity hover:opacity-90 cursor-pointer truncate ${statusMeta.barClass}`}
                        >
                          <span className="truncate">{task.title}</span>
                          {canEdit && (
                            <span className="font-mono text-[10px] opacity-85 shrink-0 hidden sm:inline">
                              {start.slice(5)}→{end.slice(5)}
                            </span>
                          )}
                        </button>
                      ) : (
                        <div className="px-4 text-xs text-slate-400 dark:text-slate-500">
                          Outside current range ({start} → {end})
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Unscheduled Tasks */}
      {unscheduledTasks.length > 0 && (
        <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold font-display">Unscheduled Tasks</h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {unscheduledTasks.length} items
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {unscheduledTasks.slice(0, 12).map((task) => (
              <div key={task.id} className="py-2.5 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="min-w-0 text-left flex items-center gap-3 cursor-pointer"
                >
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {task.issueKey}
                  </span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {task.title}
                  </span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onUpdateTaskDates(task.id, todayStr, addDays(todayStr, 4))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Schedule this week</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
