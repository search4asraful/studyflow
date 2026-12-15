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
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { prefetchApi } from '../../lib/api';

export const MobileNav: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();

  const links = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/rooms', label: 'Rooms', icon: Timer },
    { href: '/tasks', label: 'Tasks', icon: CheckSquare },
    { href: '/analytics', label: 'Analytics', icon: BarChart3 },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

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
      // Ignore
    }
  }, [router]);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-canvas border-t border-border px-2 py-1.5 transition-[background-color,border-color] duration-150"
    >
      <div className="flex items-center justify-around gap-1">
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);

          return (
            <Link
              key={link.href}
              href={link.href}
              onTouchStart={() => handlePrefetch(link.href)}
              onMouseEnter={() => handlePrefetch(link.href)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center justify-center min-h-[44px] min-w-[56px] px-2 py-1 rounded-[6px] text-xs font-medium transition-[background-color,color] duration-150',
                isActive
                  ? 'text-accent bg-surface'
                  : 'text-foreground-muted hover:text-foreground'
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn('w-4 h-4 shrink-0', isActive ? 'text-accent' : 'text-foreground-muted')}
              />
              <span className="mt-1 leading-[1.2]">{link.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
