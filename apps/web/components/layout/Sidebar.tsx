'use client';

import React, { useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Timer,
  CheckSquare,
  BarChart3,
  Settings,
  Plus,
  LogOut,
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import { cn } from '../../lib/utils';
import { prefetchApi } from '../../lib/api';
import { OnlineActivityStatus } from './OnlineActivityStatus';

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const openCreateRoomModal = useUIStore((s) => s.openCreateRoomModal);

  const links = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/rooms', label: 'Study Rooms', icon: Timer },
    { href: '/tasks', label: 'My Tasks', icon: CheckSquare },
    { href: '/analytics', label: 'Analytics', icon: BarChart3 },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

  // Pre-warms Next.js route chunks and API cache before user clicks (perceived 0ms transition)
  const handlePrefetch = useCallback((href: string) => {
    try {
      router.prefetch(href);
      if (href === '/dashboard') {
        prefetchApi('/analytics/summary');
        prefetchApi('/rooms');
        prefetchApi('/tasks/my');
      } else if (href === '/rooms') {
        prefetchApi('/rooms');
      } else if (href === '/tasks') {
        prefetchApi('/tasks/my');
        prefetchApi('/rooms');
      } else if (href === '/analytics') {
        prefetchApi('/analytics/summary');
      }
    } catch {
      // Handled silently
    }
  }, [router]);

  return (
    <aside
      aria-label="Workspace navigation"
      className="w-56 border-r border-border bg-canvas hidden md:flex flex-col justify-between px-3 py-5 fixed top-16 left-0 bottom-0 z-30 transition-[background-color,border-color] duration-150 overflow-y-auto"
    >
      <nav className="space-y-1">
        <p className="text-xs text-foreground-muted px-3 pb-2">
          Workspace
        </p>

        {links.map((link) => {
          const Icon = link.icon;
          const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);

          return (
            <Link
              key={link.href}
              href={link.href}
              onMouseEnter={() => handlePrefetch(link.href)}
              onTouchStart={() => handlePrefetch(link.href)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-medium transition-[background-color,color] duration-150 group relative min-h-[38px]',
                isActive
                  ? 'bg-surface text-foreground'
                  : 'text-foreground-secondary hover:text-foreground hover:bg-surface/70'
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accent"
                />
              )}
              <Icon
                aria-hidden="true"
                className={cn(
                  'w-4 h-4 shrink-0 transition-colors duration-150',
                  isActive ? 'text-accent' : 'text-foreground-muted group-hover:text-foreground-secondary'
                )}
              />
              <span className="leading-[1.3]">{link.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom section: Primary room action, quiet sign out, telemetry strip */}
      <div className="space-y-3 pt-4 border-t border-border-subtle">
        <div className="space-y-1">
          <button
            type="button"
            onClick={openCreateRoomModal}
            className="w-full h-9 flex items-center justify-center gap-2 px-3 rounded-[6px] bg-accent hover:bg-accent-hover text-accent-contrast text-sm font-medium border border-accent transition-[background-color,transform] duration-150 active:translate-y-px cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>New room</span>
          </button>

          <button
            onClick={() => logout()}
            className="w-full h-9 flex items-center gap-2.5 px-3 rounded-[6px] text-sm font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 bg-rose-500/5 hover:bg-rose-500/12 border border-rose-500/20 hover:border-rose-500/35 transition-[background-color,border-color,color] duration-150 cursor-pointer"
            title="Sign out of StudyFlow"
            type="button"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>

        <OnlineActivityStatus />
      </div>
    </aside>
  );
};
