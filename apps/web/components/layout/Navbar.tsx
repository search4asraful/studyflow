'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Search,
  Globe,
  ArrowUpRight,
  ArrowRight,
  LogOut,
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { CommandPalette } from '../ui/CommandPalette';
import { ThemeToggle } from '../ui/ThemeToggle';
import { cn } from '../../lib/utils';

export interface NavbarProps {
  variant?: 'auto' | 'frontend' | 'admin';
}

export const Navbar: React.FC<NavbarProps> = ({ variant = 'auto' }) => {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const logout = useAuthStore((s) => s.logout);

  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isMac, setIsMac] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);

  // Determine if we are rendering in the Admin Panel or Frontend
  const isAdminPanel =
    variant === 'admin' ||
    (variant !== 'frontend' &&
      pathname !== null &&
      (pathname.startsWith('/dashboard') ||
        pathname.startsWith('/rooms') ||
        pathname.startsWith('/tasks') ||
        pathname.startsWith('/analytics') ||
        pathname.startsWith('/settings') ||
        pathname.startsWith('/admin')));

  // Hydration safety & background session verification
  useEffect(() => {
    setMounted(true);
    checkAuth();
    if (typeof window !== 'undefined') {
      setIsMac(/(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent));
    }
  }, [checkAuth]);

  // Global hotkey listener for Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Subtle scroll state & 1px scroll-progress hairline for the frontend header only
  useEffect(() => {
    if (isAdminPanel) return;
    const updateScroll = () => {
      setIsScrolled(window.scrollY > 8);
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / scrollable)));
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, [isAdminPanel]);

  const isUserLoggedIn = mounted && (Boolean(user) || isAuthenticated);

  return (
    <>
      {!isAdminPanel ? (
        /* Frontend: Architectural Ruled Console Header (transparent until scroll) */
        <header
          className={cn(
            'sticky top-0 z-40 w-full border-b transition-[background-color,border-color] duration-200 motion-reduce:transition-none',
            isScrolled
              ? 'bg-canvas border-border'
              : 'bg-transparent border-transparent'
          )}
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div
              className={cn(
                'h-14 flex items-stretch justify-between border-x transition-colors duration-200 motion-reduce:transition-none',
                isScrolled ? 'border-border' : 'border-transparent'
              )}
            >
              {/* LEFT CELL: Brand */}
              <Link
                href="/"
                className="flex items-center gap-2.5 px-4 sm:px-6 select-none hover:bg-surface transition-colors duration-150 shrink-0"
                title="StudyFlow Home"
              >
                <img
                  src="/studyflow.png"
                  alt="StudyFlow logo"
                  className="w-7 h-7 object-contain shrink-0"
                />
                <span className="font-medium text-[15px] tracking-[-0.025em] text-foreground leading-none">
                  StudyFlow
                </span>
              </Link>

              {/* RIGHT CELLS: Ruled Utility & Auth Strip (exact existing controls, zero added) */}
              <div
                className={cn(
                  'flex items-stretch divide-x border-l transition-colors duration-200 motion-reduce:transition-none shrink-0',
                  isScrolled
                    ? 'border-border divide-border'
                    : 'border-transparent divide-transparent'
                )}
              >
                {/* Quick Search Trigger */}
                <button
                  onClick={() => setIsCommandOpen(true)}
                  className="hidden sm:inline-flex items-center gap-2.5 px-4 lg:px-5 text-xs text-foreground-muted hover:text-foreground hover:bg-surface transition-[background-color,color] duration-150 cursor-pointer"
                  title={`Quick Search (${isMac ? '⌘ + K' : 'Ctrl + K'})`}
                  type="button"
                >
                  <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline">Search</span>
                  <kbd className="font-measured text-xs text-foreground-secondary leading-none">
                    {isMac ? '⌘K' : 'Ctrl K'}
                  </kbd>
                </button>

                {/* Theme Toggle Cell */}
                <div className="flex items-stretch">
                  <ThemeToggle className="h-full w-12 sm:w-14 rounded-none border-0 bg-transparent hover:bg-surface" />
                </div>

                {/* Auth / Account Cells */}
                {!mounted ? (
                  <div className="w-24 bg-surface-subtle animate-pulse motion-reduce:animate-none" />
                ) : isUserLoggedIn ? (
                  <>
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center gap-1.5 px-3.5 sm:px-5 text-xs font-medium text-accent-contrast bg-accent hover:bg-accent-hover transition-colors duration-150"
                      title="Go to Dashboard"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">Dashboard</span>
                    </Link>

                    <Link
                      href="/settings"
                      className="inline-flex items-center gap-2 px-3 sm:px-4 hover:bg-surface transition-colors duration-150 select-none"
                      title="Account Settings"
                    >
                      {user?.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.name || 'User'}
                          className="w-5 h-5 rounded-[4px] object-cover shrink-0"
                        />
                      ) : (
                        <span className="w-5 h-5 rounded-[4px] bg-accent-muted text-accent flex items-center justify-center font-medium text-xs shrink-0">
                          {(user?.name || 'U').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="hidden md:inline text-xs font-medium text-foreground truncate max-w-28">
                        {user?.name?.split(' ')[0] || 'User'}
                      </span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => logout()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 text-xs font-medium text-foreground-secondary hover:text-rose-600 dark:hover:text-rose-300 hover:bg-surface transition-colors duration-150 cursor-pointer"
                      title="Sign out"
                      aria-label="Sign out"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden lg:inline">Sign out</span>
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      className="inline-flex items-center justify-center px-4 sm:px-5 text-xs font-medium text-foreground-secondary hover:text-foreground hover:bg-surface transition-colors duration-150"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/register"
                      className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-6 text-xs font-medium text-accent-contrast bg-accent hover:bg-accent-hover transition-colors duration-150"
                    >
                      <span>Register</span>
                      <ArrowRight className="w-3.5 h-3.5 hidden sm:inline shrink-0" aria-hidden="true" />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Hairline 1px scroll-progress rail */}
          <div
            aria-hidden="true"
            className="h-px w-full bg-accent origin-left transition-transform duration-100 ease-out motion-reduce:transition-none"
            style={{ transform: `scaleX(${scrollProgress})` }}
          />
        </header>
      ) : (
        /* Admin / Post-login Panel Header (unchanged) */
        <header className="sticky top-0 z-40 w-full border-b border-border bg-canvas/95 backdrop-blur-sm transition-[background-color,border-color] duration-150">
          <div
            className={cn(
              'h-16 flex items-center justify-between gap-3 sm:gap-6',
              'w-full px-4 sm:px-6 lg:px-8'
            )}
          >
            {/* LEFT: Brand */}
            <div className="flex items-center shrink-0">
              <Link
                href="/dashboard"
                className="flex items-center gap-2.5 group select-none"
                title="StudyFlow Dashboard"
              >
                <img
                  src="/studyflow.png"
                  alt="StudyFlow logo"
                  className="w-8 h-8 object-contain shrink-0"
                />
                <span className="font-medium text-[15px] tracking-[-0.02em] text-foreground">
                  StudyFlow
                </span>
              </Link>
            </div>

            {/* RIGHT: Quick Search (Ctrl/Command + K), Theme Toggle, Website View, User Profile / Logout */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Quick Search Button */}
              <button
                onClick={() => setIsCommandOpen(true)}
                className="h-9 px-2.5 sm:px-3 hidden sm:inline-flex items-center gap-2.5 rounded-[6px] bg-surface-subtle hover:bg-surface-elevated border border-border hover:border-border-strong transition-[background-color,border-color,color] duration-150 cursor-pointer group"
                title={`Quick Search (${isMac ? '⌘ + K' : 'Ctrl + K'})`}
                type="button"
              >
                <Search className="w-3.5 h-3.5 text-foreground-muted group-hover:text-foreground transition-colors" />
                <span className="hidden lg:inline text-xs text-foreground-muted group-hover:text-foreground-secondary transition-colors">
                  Search
                </span>
                <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] bg-surface border border-border font-measured text-[11px] font-normal text-foreground-secondary group-hover:text-foreground transition-colors select-none leading-none">
                  <span>{isMac ? '⌘' : 'Ctrl'}</span>
                  <span>K</span>
                </kbd>
              </button>

              {/* Theme Toggle (Explicit h-9 w-9) */}
              <ThemeToggle />

              {/* Website View Toggle (Explicit h-9) */}
              <Link
                href="/"
                className="h-9 px-3 sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-[6px] text-xs font-medium text-foreground-secondary hover:text-foreground bg-surface hover:bg-surface-elevated border border-border hover:border-border-strong transition-[background-color,border-color,color] duration-150"
                title="View Website"
              >
                <Globe className="w-3.5 h-3.5 text-cool" />
                <span className="hidden sm:inline">Website</span>
                <ArrowUpRight className="w-3 h-3 opacity-70 hidden md:inline" />
              </Link>

              {/* User Profile / Logout */}
              {!mounted ? (
                <div className="h-9 w-20 bg-surface-subtle animate-pulse rounded-[6px]" />
              ) : isUserLoggedIn ? (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Link
                    href="/settings"
                    className="h-9 px-2 sm:px-2.5 inline-flex items-center gap-2 rounded-[6px] bg-surface hover:bg-surface-elevated border border-border hover:border-border-strong transition-[background-color,border-color] duration-150 select-none"
                    title="Account Settings"
                  >
                    {user?.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name || 'User'}
                        className="w-5 h-5 rounded-[4px] object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="w-5 h-5 rounded-[4px] bg-accent-muted border border-accent/30 text-accent flex items-center justify-center font-medium text-xs shrink-0">
                        {(user?.name || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}

                    <span className="hidden sm:inline-block text-xs font-medium text-foreground truncate max-w-27.5">
                      {user?.name?.split(' ')[0] || 'User'}
                    </span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => logout()}
                    className="h-9 px-2.5 inline-flex md:hidden items-center justify-center gap-1.5 rounded-[6px] text-xs font-medium text-rose-700 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 hover:border-rose-500/40 transition-[background-color,border-color,color,transform] duration-150 cursor-pointer active:translate-y-px group"
                    title="Sign Out"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden xs:inline md:hidden text-xs">Sign Out</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
      )}

      {/* Global Command Palette Spotlight Dialog */}
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
    </>
  );
};
