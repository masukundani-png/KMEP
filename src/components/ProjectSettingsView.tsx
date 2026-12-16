import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, Trash2, UserMinus } from 'lucide-react';
import {
  createProjectInvite,
  deleteProjectInvite,
  removeProjectMember,
  subscribeProjectInvites,
  toggleProjectInvite,
  updateMemberRole,
} from '../services/pmService';
import {
  SCHEMA_LIMITS,
  type MemberRole,
  type Project,
  type ProjectInvite,
  type ProjectMember,
  type ProjectStatus,
} from '../types/pm';

interface ProjectSettingsViewProps {
  project: Project;
  members: ProjectMember[];
  currentUserId: string;
  isOwner: boolean;
  isAdmin: boolean;
  onUpdateProject: (patch: { name?: string; description?: string; status?: ProjectStatus; targetDate?: string }) => Promise<void>;
  onDeleteProject: () => Promise<void>;
}

export function ProjectSettingsView({
  project,
  members,
  currentUserId,
  isOwner,
  isAdmin,
  onUpdateProject,
  onDeleteProject,
}: ProjectSettingsViewProps) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description || '');
  const [targetDate, setTargetDate] = useState(project.targetDate || '');
  const [status, setStatus] = useState<ProjectStatus>(project.status);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [invites, setInvites] = useState<ProjectInvite[]>([]);
  const [inviteRole, setInviteRole] = useState<Exclude<MemberRole, 'owner'>>('member');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  useEffect(() => {
    setName(project.name);
    setDescription(project.description || '');
    setTargetDate(project.targetDate || '');
    setStatus(project.status);
  }, [project.id, project.name, project.description, project.targetDate, project.status]);

  useEffect(() => {
    if (!isAdmin) {
      setInvites([]);
      return;
    }
    return subscribeProjectInvites(project.id, setInvites);
  }, [project.id, isAdmin]);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      await onUpdateProject({
        name: name.trim(),
        description: description.trim(),
        status,
        targetDate,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvite = async () => {
    if (!isAdmin) return;
    await createProjectInvite(project, currentUserId, inviteRole);
  };

  const handleCopyCode = async (inviteId: string) => {
    const code = `${project.id}:${inviteId}`;
    await navigator.clipboard.writeText(code);
    setCopiedId(inviteId);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* General Project Settings */}
      <form
        onSubmit={handleSaveDetails}
        className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold font-display">Project Details</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Key <span className="font-mono">{project.key}</span> · Created by owner
            </p>
          </div>
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Project Name</label>
            <input
              type="text"
              disabled={!isAdmin}
              required
              maxLength={SCHEMA_LIMITS.PROJECT_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-70"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Status</label>
            <select
              disabled={!isAdmin}
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-70"
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Description</label>
          <textarea
            rows={3}
            disabled={!isAdmin}
            maxLength={SCHEMA_LIMITS.PROJECT_DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-70"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Target Launch Date</label>
            <input
              type="date"
              disabled={!isAdmin}
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-70"
            />
          </div>

          {isAdmin && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Team Members */}
      <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold font-display">Team Members</h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {members.length} members
          </span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {members.map((m) => (
            <div key={m.uid} className="px-6 py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {m.photoURL ? (
                  <img
                    src={m.photoURL}
                    alt={m.displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 text-xs font-semibold flex items-center justify-center shrink-0">
                    {m.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">
                    {m.displayName} {m.uid === currentUserId ? '(You)' : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {isAdmin && m.role !== 'owner' ? (
                  <select
                    aria-label={`Role for ${m.displayName}`}
                    value={m.role}
                    onChange={(e) =>
                      updateMemberRole(project.id, m.uid, e.target.value as Exclude<MemberRole, 'owner'>)
                    }
                    className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                  </select>
                ) : (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">
                    {m.role}
                  </span>
                )}

                {isAdmin && m.role !== 'owner' && (
                  <button
                    type="button"
                    onClick={() => removeProjectMember(project.id, m.uid)}
                    title="Remove member"
                    aria-label={`Remove ${m.displayName}`}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Invite Codes */}
      {isAdmin && (
        <div className="bg-white dark:bg-[#080B12] border border-slate-200 dark:border-slate-800/80 rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold font-display">Invite Codes</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generate a project invite code so teammates can join directly from their sidebar.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Exclude<MemberRole, 'owner'>)}
                className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#05070C]"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="button"
                onClick={handleCreateInvite}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Create Invite Code</span>
              </button>
            </div>
          </div>

          {invites.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-slate-500">No active invite codes yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {invites.map((inv) => {
                const fullCode = `${project.id}:${inv.id}`;
                return (
                  <div key={inv.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                        {fullCode}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Role: {inv.role} · {inv.active ? 'Active' : 'Paused'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(inv.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === inv.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === inv.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleProjectInvite(project.id, inv.id, !inv.active)}
                        className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {inv.active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteProjectInvite(project.id, inv.id)}
                        aria-label="Delete invite"
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Danger Zone */}
      {isOwner && (
        <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold font-display text-red-700 dark:text-red-400">
            Delete Project
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Type <span className="font-mono font-semibold">{project.key}</span> to permanently delete this project workspace.
          </p>
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={project.key}
              className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-36"
            />
            <button
              type="button"
              disabled={deleteConfirmText !== project.key}
              onClick={onDeleteProject}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 cursor-pointer"
            >
              Delete Project
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
