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
import { cn } from '../../lib/utils';
import { prefetchApi } from '../../lib/api';
import { OnlineActivityStatus } from './OnlineActivityStatus';

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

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
    <aside className="w-64 border-r border-border bg-surface/95 backdrop-blur-md hidden md:flex flex-col justify-between p-4 fixed top-16 left-0 bottom-0 z-30 transition-colors duration-200 overflow-y-auto">
      <div className="space-y-4">
        {/* Navigation Section */}
        <div>
          <span className="text-xs font-medium text-foreground-muted px-3 mb-2 block">
            Navigation
          </span>

          <div className="space-y-1">
            {links.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onMouseEnter={() => handlePrefetch(link.href)}
                  onTouchStart={() => handlePrefetch(link.href)}
                  className={cn(
                    'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-[background-color,border-color,color] duration-150 group relative',
                    isActive
                      ? 'bg-accent-muted text-accent font-semibold border border-accent/30'
                      : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle border border-transparent'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={cn(
                        'w-4 h-4 transition-colors',
                        isActive ? 'text-accent' : 'text-foreground-muted'
                      )}
                    />
                    <span>{link.label}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Section: Activity Status & Sign Out */}
      <div className="space-y-3 pt-3">
        {/* Quick Room Action */}
        <Link
          href="/rooms/create"
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-accent hover:bg-accent-hover text-accent-contrast text-sm font-semibold shadow-sm shadow-accent/20 transition-[background-color,box-shadow,transform] duration-150 group active:scale-[0.98]"
        >
          <Plus className="w-4 h-4" />
          <span>New Room</span>
        </Link>

        {/* Sign Out Button */}
        <button
          onClick={() => logout()}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-medium text-red-600 hover:text-red-700 dark:text-red-300 dark:hover:text-red-200 hover:bg-red-500/10 border border-red-500/25 hover:border-red-500/40 transition-[background-color,border-color,color] duration-150 cursor-pointer"
          title="Sign out of StudyFlow"
          type="button"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>

        {/* Dynamic Online Activity & Peer Reachability Card */}
        <OnlineActivityStatus />
      </div>
    </aside>
  );
};
