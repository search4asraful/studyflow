'use client';

import React from 'react';
import { SafeUser, Task } from '@studyflow/shared';
import { cn } from '../../lib/utils';

export function getTaskAssignees(task: Task): SafeUser[] {
  if (task.assignees && task.assignees.length > 0) {
    return task.assignees;
  }
  if (task.assignee) {
    return [task.assignee];
  }
  return [];
}

interface AssigneeStackProps {
  task: Task;
  currentUserId?: string;
  compact?: boolean;
  className?: string;
}

export const AssigneeStack: React.FC<AssigneeStackProps> = ({
  task,
  currentUserId,
  compact = false,
  className,
}) => {
  const assignees = getTaskAssignees(task);
  if (assignees.length === 0) return null;

  const isCurrentUserAssigned = Boolean(
    currentUserId && assignees.some((a) => a.id === currentUserId)
  );

  const visible = assignees.slice(0, 3);
  const overflowCount = assignees.length - visible.length;
  const tooltip = assignees.map((a) => (a.id === currentUserId ? `${a.name} (You)` : a.name)).join(', ');

  let label: string;
  if (assignees.length === 1) {
    label = isCurrentUserAssigned ? 'You' : assignees[0].name;
  } else if (isCurrentUserAssigned) {
    label = `You + ${assignees.length - 1}`;
  } else {
    label = `${assignees[0].name} +${assignees.length - 1}`;
  }

  return (
    <div
      className={cn('inline-flex items-center gap-1.5 min-w-0', className)}
      title={tooltip}
    >
      <div className="flex items-center -space-x-1.5 shrink-0">
        {visible.map((person) =>
          person.avatarUrl ? (
            <img
              key={person.id}
              src={person.avatarUrl}
              alt={person.name}
              className="w-4 h-4 rounded-full object-cover border border-surface ring-1 ring-border/70 shrink-0"
            />
          ) : (
            <div
              key={person.id}
              className={cn(
                'w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold border border-surface ring-1 shrink-0',
                person.id === currentUserId
                  ? 'bg-accent text-white ring-accent/50'
                  : 'bg-accent/20 text-accent ring-accent/30'
              )}
            >
              {person.name.charAt(0).toUpperCase()}
            </div>
          )
        )}
        {overflowCount > 0 && (
          <div className="w-4 h-4 rounded-full bg-surface-elevated border border-surface ring-1 ring-border text-[8px] font-mono font-bold text-foreground-secondary flex items-center justify-center shrink-0">
            +{overflowCount}
          </div>
        )}
      </div>

      {!compact && (
        isCurrentUserAssigned && assignees.length === 1 ? (
          <span className="inline-flex items-center text-[9px] font-semibold text-accent bg-accent/10 px-1.5 py-0.2 rounded border border-accent/20 shrink-0">
            You
          </span>
        ) : (
          <span
            className={cn(
              'truncate max-w-24 text-[10px] font-medium',
              isCurrentUserAssigned ? 'text-accent font-semibold' : 'text-foreground-secondary'
            )}
          >
            {label}
          </span>
        )
      )}
    </div>
  );
};
