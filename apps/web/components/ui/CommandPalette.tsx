'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Timer,
  CheckSquare,
  BarChart3,
  Settings,
  Plus,
  Moon,
  Sun,
  Sparkles,
  Search,
  X,
  ArrowRight,
  Home,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/authStore';
import { triggerConfetti } from '../../lib/confetti';
import { cn } from '../../lib/utils';

interface CommandItem {
  id: string;
  category: 'Navigation' | 'Actions' | 'Tools';
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const isLoggedIn = mounted && (Boolean(user) || isAuthenticated);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Pre-warm only routes allowed for the current session state
  useEffect(() => {
    if (!isOpen) return;
    try {
      if (isLoggedIn) {
        router.prefetch('/dashboard');
        router.prefetch('/rooms');
        router.prefetch('/tasks');
        router.prefetch('/analytics');
        router.prefetch('/settings');
        router.prefetch('/rooms/create');
      } else {
        router.prefetch('/');
        router.prefetch('/login');
        router.prefetch('/register');
      }
    } catch {
      // Handled silently
    }
  }, [isOpen, isLoggedIn, router]);

  // Lock body scroll cleanly when open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  const commands: CommandItem[] = useMemo(() => {
    const authCommands: CommandItem[] = [
      {
        id: 'nav-dashboard',
        category: 'Navigation',
        title: 'Dashboard',
        subtitle: 'Overview of daily goal, streak, rooms, and tasks',
        icon: <LayoutDashboard className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G D',
        action: () => router.push('/dashboard'),
      },
      {
        id: 'nav-rooms',
        category: 'Navigation',
        title: 'Study rooms',
        subtitle: 'Browse public rooms or join with an invite code',
        icon: <Timer className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G R',
        action: () => router.push('/rooms'),
      },
      {
        id: 'nav-tasks',
        category: 'Navigation',
        title: 'My tasks',
        subtitle: 'Manage personal and shared room tasks',
        icon: <CheckSquare className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G T',
        action: () => router.push('/tasks'),
      },
      {
        id: 'nav-analytics',
        category: 'Navigation',
        title: 'Analytics',
        subtitle: 'Focus trends, streaks, and session history',
        icon: <BarChart3 className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G A',
        action: () => router.push('/analytics'),
      },
      {
        id: 'nav-settings',
        category: 'Navigation',
        title: 'Settings',
        subtitle: 'Profile, daily goal, audio cues, and security',
        icon: <Settings className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G S',
        action: () => router.push('/settings'),
      },
      {
        id: 'act-create-room',
        category: 'Actions',
        title: 'New study room',
        subtitle: 'Configure Pomodoro intervals and access',
        icon: <Plus className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'C R',
        action: () => router.push('/rooms/create'),
      },
    ];

    const guestCommands: CommandItem[] = [
      {
        id: 'nav-home',
        category: 'Navigation',
        title: 'Home',
        subtitle: 'Return to the StudyFlow overview page',
        icon: <Home className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G H',
        action: () => router.push('/'),
      },
      {
        id: 'nav-login',
        category: 'Navigation',
        title: 'Sign in',
        subtitle: 'Access your study rooms, timers, and tasks',
        icon: <LogIn className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G L',
        action: () => router.push('/login'),
      },
      {
        id: 'nav-register',
        category: 'Navigation',
        title: 'Create account',
        subtitle: 'Start tracking synchronized study sessions',
        icon: <UserPlus className="w-4 h-4" aria-hidden="true" />,
        shortcut: 'G C',
        action: () => router.push('/register'),
      },
    ];

    const sharedCommands: CommandItem[] = [
      {
        id: 'act-toggle-theme',
        category: 'Actions',
        title: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`,
        subtitle: 'Toggle between dark graphite and light paper',
        icon:
          theme === 'dark' ? (
            <Sun className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4" aria-hidden="true" />
          ),
        shortcut: 'T',
        action: () => toggleTheme(),
      },
      {
        id: 'act-confetti',
        category: 'Tools',
        title: 'Trigger confetti burst',
        subtitle: 'Play a brief particle celebration',
        icon: <Sparkles className="w-4 h-4" aria-hidden="true" />,
        action: () => triggerConfetti({ particleCount: 100 }),
      },
    ];

    return isLoggedIn
      ? [...authCommands, ...sharedCommands]
      : [...guestCommands, ...sharedCommands];
  }, [isLoggedIn, router, theme, toggleTheme]);

  const filteredCommands = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.subtitle && c.subtitle.toLowerCase().includes(q)) ||
        c.category.toLowerCase().includes(q)
    );
  }, [commands, search]);

  // Keep selectedIndex within bounds when filtered list changes
  useEffect(() => {
    if (selectedIndex >= filteredCommands.length) {
      setSelectedIndex(0);
    }
  }, [filteredCommands.length, selectedIndex]);

  // Immediate focus on open
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelectedIndex(0);
      requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      });
    }
  }, [isOpen]);

  const handleSelect = useCallback(
    (command: CommandItem) => {
      onClose();
      command.action();
    },
    [onClose]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filteredCommands.length === 0 ? 0 : prev < filteredCommands.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filteredCommands.length === 0 ? 0 : prev > 0 ? prev - 1 : filteredCommands.length - 1
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredCommands[selectedIndex]) {
          handleSelect(filteredCommands[selectedIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex, onClose, handleSelect]);

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      aria-hidden={!isOpen}
      className={cn(
        'fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 transition-opacity duration-150 ease-out motion-reduce:transition-none',
        isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      )}
    >
      {/* Flat dark backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/55"
        aria-hidden="true"
      />

      {/* Console dialog */}
      <div
        className={cn(
          'relative w-full max-w-lg bg-surface border border-border-strong rounded-[10px] overflow-hidden z-10 transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none',
          isOpen
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-1.5'
        )}
      >
        {/* Search input bar */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-surface focus-within:border-accent transition-colors duration-150">
          <Search className="w-4 h-4 text-foreground-muted shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            placeholder={
              isLoggedIn
                ? 'Search rooms, tasks, or commands…'
                : 'Search navigation or actions…'
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedIndex(0);
            }}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full bg-transparent text-sm text-foreground placeholder:text-foreground-muted focus:outline-none focus-visible:outline-none"
          />
          {search ? (
            <button
              onClick={() => {
                setSearch('');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              className="text-foreground-muted hover:text-foreground p-1 rounded-[4px] transition-colors duration-150 cursor-pointer"
              type="button"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-xs font-measured text-foreground-muted bg-surface-subtle border border-border rounded-[4px] select-none leading-none">
              Esc
            </kbd>
          )}
        </div>

        {/* Results list */}
        <div className="max-h-80 overflow-y-auto py-1.5 overscroll-contain">
          {filteredCommands.length === 0 ? (
            <div className="text-center py-10 px-4 text-sm text-foreground-muted">
              No matching commands found.
            </div>
          ) : (
            filteredCommands.map((command, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={command.id}
                  onClick={() => handleSelect(command)}
                  onMouseEnter={() => {
                    if (selectedIndex !== idx) setSelectedIndex(idx);
                  }}
                  type="button"
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-[background-color,color] duration-100 cursor-pointer select-none relative',
                    isSelected
                      ? 'bg-surface-elevated text-foreground'
                      : 'text-foreground-secondary hover:text-foreground hover:bg-surface-elevated/60'
                  )}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-0.5 bg-accent"
                    />
                  )}

                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'shrink-0 transition-colors duration-100',
                        isSelected ? 'text-accent' : 'text-foreground-muted'
                      )}
                    >
                      {command.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="text-sm font-medium truncate leading-[1.3]">
                          {command.title}
                        </span>
                        <span className="text-xs text-foreground-muted shrink-0">
                          {command.category}
                        </span>
                      </div>
                      {command.subtitle && (
                        <p className="text-xs text-foreground-muted truncate mt-0.5 leading-[1.35]">
                          {command.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {command.shortcut && (
                      <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-xs font-measured text-foreground-muted bg-surface-subtle border border-border rounded-[4px] leading-none">
                        {command.shortcut}
                      </kbd>
                    )}
                    <ArrowRight
                      aria-hidden="true"
                      className={cn(
                        'w-3.5 h-3.5 shrink-0 transition-opacity duration-100',
                        isSelected ? 'text-accent opacity-100' : 'opacity-0'
                      )}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="px-4 py-2.5 bg-surface-subtle border-t border-border-subtle flex items-center justify-between text-xs text-foreground-muted select-none">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded-[4px] bg-surface border border-border font-measured text-xs leading-none">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded-[4px] bg-surface border border-border font-measured text-xs leading-none">
                ↵
              </kbd>
              <span>Select</span>
            </span>
          </div>

          <span className="text-xs text-foreground-muted">
            {isLoggedIn ? 'Workspace' : 'Public'}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};
