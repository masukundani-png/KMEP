import React, { useEffect, useState } from 'react';
import { Check, MessageSquare, Plus, Trash2, X } from 'lucide-react';
import {
  addSubtask,
  addTaskComment,
  deleteSubtask,
  deleteTaskComment,
  subscribeSubtasks,
  subscribeTaskComments,
  toggleSubtask,
} from '../services/pmService';
import {
  SCHEMA_LIMITS,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
  type ProjectMember,
  type Sprint,
  type Subtask,
  type Task,
  type TaskComment,
  type TaskPriority,
  type TaskStatus,
} from '../types/pm';

interface TaskDetailDrawerProps {
  task: Task | null;
  projectId: string;
  members: ProjectMember[];
  sprints: Sprint[];
  currentUser: { uid: string; displayName: string; photoURL?: string };
  canEdit: boolean;
  canDelete: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onUpdateTask: (taskId: string, patch: Partial<Task>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

export function TaskDetailDrawer({
  task,
  projectId,
  members,
  sprints,
  currentUser,
  canEdit,
  canDelete,
  isAdmin,
  onClose,
  onUpdateTask,
  onDeleteTask,
}: TaskDetailDrawerProps) {
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitleDraft(task.title);
    setDescDraft(task.description || '');
    setConfirmDelete(false);
  }, [task?.id, task?.title, task?.description]);

  useEffect(() => {
    if (!task) {
      setSubtasks([]);
      setComments([]);
      return;
    }
    const unsubSub = subscribeSubtasks(projectId, task.id, setSubtasks);
    const unsubCmt = subscribeTaskComments(projectId, task.id, setComments);
    return () => {
      unsubSub();
      unsubCmt();
    };
  }, [projectId, task?.id]);

  if (!task) return null;

  const canModifyTitleDesc = canEdit && (isAdmin || task.createdBy === currentUser.uid);

  const handleTitleBlur = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== task.title && canModifyTitleDesc) {
      onUpdateTask(task.id, { title: clean });
    } else {
      setTitleDraft(task.title);
    }
  };

  const handleDescBlur = () => {
    const clean = descDraft.trim();
    if (clean !== (task.description || '') && canModifyTitleDesc) {
      onUpdateTask(task.id, { description: clean });
    }
  };

  const handleAddLabel = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = labelInput.trim().slice(0, SCHEMA_LIMITS.TASK_LABEL_MAX);
    if (!clean || task.labels.includes(clean) || task.labels.length >= SCHEMA_LIMITS.TASK_LABELS_MAX) return;
    onUpdateTask(task.id, { labels: [...task.labels, clean] });
    setLabelInput('');
  };

  const handleRemoveLabel = (label: string) => {
    onUpdateTask(task.id, { labels: task.labels.filter((l) => l !== label) });
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSubtask.trim();
    if (!clean) return;
    setNewSubtask('');
    await addSubtask(projectId, task.id, currentUser.uid, clean);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newComment.trim();
    if (!clean) return;
    setNewComment('');
    await addTaskComment(projectId, task.id, currentUser, clean);
  };

  const completedSubtasks = subtasks.filter((s) => s.completed).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-2xl bg-white dark:bg-[#080B12] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{task.issueKey}</span>
            <span aria-hidden="true">/</span>
            <span>{TASK_STATUS_META[task.status].label}</span>
          </div>

          <div className="flex items-center gap-2">
            {canDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteTask(task.id);
                      onClose();
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded-md bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-1 text-xs text-slate-500 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  title="Delete task"
                  aria-label="Delete task"
                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Title & Description */}
          <div className="space-y-3">
            <input
              type="text"
              value={titleDraft}
              disabled={!canModifyTitleDesc}
              maxLength={SCHEMA_LIMITS.TASK_TITLE_MAX}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleTitleBlur}
              className="w-full text-xl font-bold font-display bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-sky-500 rounded-md px-2 py-1 -mx-2 focus:outline-none disabled:opacity-90"
            />
            <textarea
              rows={4}
              value={descDraft}
              disabled={!canModifyTitleDesc}
              maxLength={SCHEMA_LIMITS.TASK_DESC_MAX}
              onChange={(e) => setDescDraft(e.target.value)}
              onBlur={handleDescBlur}
              placeholder="Add acceptance criteria, technical notes, or links..."
              className="w-full text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#05070C] border border-slate-200 dark:border-slate-800 rounded-md p-3 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:opacity-80"
            />
          </div>

          {/* Properties Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-y border-slate-200 dark:border-slate-800 py-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">Status</label>
              <select
                disabled={!canEdit}
                value={task.status}
                onChange={(e) => onUpdateTask(task.id, { status: e.target.value as TaskStatus })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {TASK_STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">Priority</label>
              <select
                disabled={!canEdit}
                value={task.priority}
                onChange={(e) => onUpdateTask(task.id, { priority: e.target.value as TaskPriority })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">Assignee</label>
              <select
                disabled={!canEdit}
                value={task.assigneeId || ''}
                onChange={(e) => {
                  const uid = e.target.value;
                  const member = members.find((m) => m.uid === uid);
                  onUpdateTask(task.id, {
                    assigneeId: uid,
                    assigneeName: member?.displayName || '',
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">Sprint</label>
              <select
                disabled={!canEdit}
                value={task.sprintId || ''}
                onChange={(e) => onUpdateTask(task.id, { sprintId: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Backlog</option>
                {sprints.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">Story Points</label>
              <input
                type="number"
                disabled={!canEdit}
                min={0}
                max={100}
                value={task.points}
                onChange={(e) => onUpdateTask(task.id, { points: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">Start → Due Date</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  disabled={!canEdit}
                  value={task.startDate || ''}
                  onChange={(e) => onUpdateTask(task.id, { startDate: e.target.value })}
                  className="w-full px-1.5 py-1.5 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="date"
                  disabled={!canEdit}
                  value={task.dueDate || ''}
                  onChange={(e) => onUpdateTask(task.id, { dueDate: e.target.value })}
                  className="w-full px-1.5 py-1.5 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </div>

          {/* Labels */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Labels</span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {task.labels.length}/{SCHEMA_LIMITS.TASK_LABELS_MAX}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {task.labels.map((label) => (
                <span key={label} className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                  <span>#{label}</span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleRemoveLabel(label)}
                      aria-label={`Remove label ${label}`}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
              {canEdit && task.labels.length < SCHEMA_LIMITS.TASK_LABELS_MAX && (
                <form onSubmit={handleAddLabel} className="inline-flex items-center gap-1.5">
                  <input
                    type="text"
                    value={labelInput}
                    maxLength={SCHEMA_LIMITS.TASK_LABEL_MAX}
                    onChange={(e) => setLabelInput(e.target.value)}
                    placeholder="Add label..."
                    className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-28"
                  />
                  <button
                    type="submit"
                    className="p-1 rounded-md text-slate-500 hover:text-sky-500 cursor-pointer"
                    aria-label="Add label"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Subtasks Checklist */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold font-display">Subtasks</h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {completedSubtasks}/{subtasks.length}
              </span>
            </div>

            {subtasks.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {subtasks.map((sub) => (
                  <div key={sub.id} className="px-3 py-2 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => toggleSubtask(projectId, task.id, sub.id, !sub.completed)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          sub.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {sub.completed && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        className={`text-sm truncate ${
                          sub.completed ? 'line-through text-slate-400 dark:text-slate-500' : ''
                        }`}
                      >
                        {sub.title}
                      </span>
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => deleteSubtask(projectId, task.id, sub.id)}
                        aria-label="Delete subtask"
                        className="text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canEdit && (
              <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.SUBTASK_TITLE_MAX}
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add a checklist item..."
                  className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  Add Item
                </button>
              </form>
            )}
          </div>

          {/* Comments */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <h3 className="text-sm font-semibold font-display">Discussion</h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                ({comments.length})
              </span>
            </div>

            {comments.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                No comments yet. Share updates or questions below.
              </p>
            ) : (
              <div className="space-y-3">
                {comments.map((cmt) => {
                  const dateLabel = cmt.createdAt?.toDate
                    ? cmt.createdAt.toDate().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : 'Just now';
                  const canRemoveComment = cmt.authorId === currentUser.uid || isAdmin;
                  return (
                    <div
                      key={cmt.id}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {cmt.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-400 font-mono">{dateLabel}</span>
                        </div>
                        {canRemoveComment && (
                          <button
                            type="button"
                            onClick={() => deleteTaskComment(projectId, task.id, cmt.id)}
                            aria-label="Delete comment"
                            className="text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                        {cmt.body}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {canEdit && (
              <form onSubmit={handleAddComment} className="space-y-2">
                <textarea
                  rows={2}
                  maxLength={SCHEMA_LIMITS.COMMENT_BODY_MAX}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write a comment..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 cursor-pointer"
                  >
                    Post Comment
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
