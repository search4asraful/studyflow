'use client';

import React, { useMemo, useState } from 'react';
import { RoomMember, SafeUser } from '@studyflow/shared';
import { Check, Search, User, Users, X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface AssigneePickerProps {
  members: RoomMember[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  canAssignMultiple?: boolean;
  currentUser?: SafeUser | null;
  fallbackAssignees?: SafeUser[];
}

export const AssigneePicker: React.FC<AssigneePickerProps> = ({
  members,
  selectedIds,
  onChange,
  canAssignMultiple = false,
  currentUser,
  fallbackAssignees = [],
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.user.name.toLowerCase().includes(q) ||
        (m.user.email && m.user.email.toLowerCase().includes(q))
    );
  }, [members, searchQuery]);

  const toggleMember = (userId: string) => {
    if (selectedIds.includes(userId)) {
      onChange(selectedIds.filter((id) => id !== userId));
    } else {
      onChange([...selectedIds, userId]);
    }
  };

  if (canAssignMultiple && members.length > 0) {
    const allSelected = members.length > 0 && selectedIds.length === members.length;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-semibold text-foreground-secondary flex items-center gap-1">
            <Users className="w-3 h-3 text-accent" />
            <span>Assignees</span>
            {selectedIds.length > 0 && (
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-accent/15 text-accent border border-accent/25">
                {selectedIds.length}
              </span>
            )}
          </label>
          <div className="flex items-center gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => onChange(allSelected ? [] : members.map((m) => m.userId))}
              className="text-foreground-muted hover:text-accent transition-colors cursor-pointer"
            >
              {allSelected ? 'Clear' : 'All'}
            </button>
            {selectedIds.length > 0 && !allSelected && (
              <>
                <span className="text-border">•</span>
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-foreground-muted hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-3 h-3 text-foreground-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search members..."
            className="w-full h-7 pl-7 pr-7 text-xs bg-surface border border-border/80 rounded-lg text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground cursor-pointer"
              title="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="max-h-28 overflow-y-auto rounded-lg border border-border/80 bg-surface-subtle/60 p-1 space-y-0.5">
          {filteredMembers.length === 0 ? (
            <p className="text-[11px] text-foreground-muted text-center py-2">
              No members matching &ldquo;{searchQuery}&rdquo;
            </p>
          ) : (
            filteredMembers.map((m) => {
            const isSelected = selectedIds.includes(m.userId);
            const isSelf = currentUser?.id === m.userId;

            return (
              <button
                key={m.userId}
                type="button"
                onClick={() => toggleMember(m.userId)}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left text-xs transition-all cursor-pointer',
                  isSelected
                    ? 'bg-accent/15 text-foreground border border-accent/30'
                    : 'text-foreground-secondary hover:bg-surface-elevated hover:text-foreground border border-transparent'
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {m.user.avatarUrl ? (
                    <img
                      src={m.user.avatarUrl}
                      alt={m.user.name}
                      className="w-4 h-4 rounded-full object-cover border border-border shrink-0"
                    />
                  ) : (
                    <div className="w-4 h-4 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center text-[9px] font-bold text-accent shrink-0">
                      {m.user.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="truncate font-medium">
                    {m.user.name}
                    {isSelf ? ' (You)' : ''}
                  </span>
                  {m.role !== 'MEMBER' && (
                    <span className="text-[9px] font-mono uppercase px-1 py-0.2 rounded bg-surface border border-border/70 text-foreground-muted shrink-0">
                      {m.role === 'OWNER' ? 'Host' : 'Mod'}
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    'w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors',
                    isSelected
                      ? 'bg-accent border-accent text-white'
                      : 'border-border/80 bg-surface'
                  )}
                >
                  {isSelected && <Check className="w-2.5 h-2.5" />}
                </span>
              </button>
            );
          })
          )}
        </div>
      </div>
    );
  }

  // Single-select fallback for regular members or personal task view
  const singleValue = selectedIds[0] || '';

  return (
    <div className="space-y-1">
      <label className="text-[11px] font-semibold text-foreground-secondary flex items-center gap-1">
        <User className="w-3 h-3 text-accent" />
        <span>Assignee</span>
      </label>
      <select
        value={singleValue}
        onChange={(e) => onChange(e.target.value ? [e.target.value] : [])}
        className="input-base bg-surface-subtle text-foreground text-xs py-1.5 px-2.5 rounded-lg border-border/80 h-8"
      >
        <option value="" className="bg-surface text-foreground-muted">
          Unassigned
        </option>
        {currentUser && !members.some((m) => m.userId === currentUser.id) && (
          <option value={currentUser.id} className="bg-surface text-foreground font-semibold">
            {currentUser.name} (You)
          </option>
        )}
        {members.length > 0
          ? members.map((m) => (
              <option key={m.userId} value={m.userId} className="bg-surface text-foreground">
                {m.user.name}{' '}
                {m.userId === currentUser?.id ? '(You)' : `(${m.role.toLowerCase()})`}
              </option>
            ))
          : fallbackAssignees
              .filter((u) => u.id !== currentUser?.id)
              .map((u) => (
                <option key={u.id} value={u.id} className="bg-surface text-foreground">
                  {u.name} (Current)
                </option>
              ))}
      </select>
    </div>
  );
};
