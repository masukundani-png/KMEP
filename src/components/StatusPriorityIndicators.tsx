import React from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Circle,
  CircleDashed,
  Clock,
  Eye,
  Minus,
} from 'lucide-react';
import {
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  type TaskPriority,
  type TaskStatus,
} from '../types/pm';

export function StatusIndicator({ status, compact = false }: { status: TaskStatus; compact?: boolean }) {
  const meta = TASK_STATUS_META[status];
  const iconClass = `w-3.5 h-3.5 shrink-0 ${meta.colorClass}`;

  const renderIcon = () => {
    switch (status) {
      case 'backlog':
        return <CircleDashed className={iconClass} />;
      case 'todo':
        return <Circle className={iconClass} />;
      case 'in_progress':
        return <Clock className={iconClass} />;
      case 'in_review':
        return <Eye className={iconClass} />;
      case 'done':
        return <CheckCircle2 className={iconClass} />;
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
      {renderIcon()}
      {!compact && <span>{meta.label}</span>}
    </span>
  );
}

export function PriorityIndicator({ priority, compact = false }: { priority: TaskPriority; compact?: boolean }) {
  const meta = TASK_PRIORITY_META[priority];
  const iconClass = `w-3.5 h-3.5 shrink-0 ${meta.colorClass}`;

  const renderIcon = () => {
    switch (priority) {
      case 'urgent':
        return <AlertCircle className={iconClass} />;
      case 'high':
        return <ArrowUp className={iconClass} />;
      case 'medium':
        return <Minus className={iconClass} />;
      case 'low':
        return <ArrowDown className={iconClass} />;
    }
  };

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${meta.colorClass}`}>
      {renderIcon()}
      {!compact && <span>{meta.label}</span>}
    </span>
  );
}
