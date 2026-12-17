'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/layout/AppShell';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import {
  apiRequest,
  cachedApiRequest,
  mutateApiCache,
  invalidateApiCache,
  subscribeToRevalidation,
} from '../../lib/api';
import { AnalyticsSummary, StudyRoom, Task } from '@studyflow/shared';
import { formatMinutes } from '../../lib/utils';
import { triggerConfetti } from '../../lib/confetti';
import { playTaskCompletionSound } from '../../lib/audio';
import {
  CheckCircle2,
  Circle,
  Plus,
  Copy,
  Check,
  ArrowUpRight,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { toast } from 'sonner';

const PRIORITY_META: Record<string, { label: string; className: string }> = {
  URGENT: { label: 'Urgent', className: 'text-rose-600 dark:text-rose-400' },
  HIGH: { label: 'High', className: 'text-accent' },
  MEDIUM: { label: 'Medium', className: 'text-foreground-secondary' },
  LOW: { label: 'Low', className: 'text-foreground-muted' },
};

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const openCreateRoomModal = useUIStore((s) => s.openCreateRoomModal);
  const profile = useAuthStore((s) => s.profile);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [rooms, setRooms] = useState<StudyRoom[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDashboardData() {
      try {
        const [analyticsData, roomsData, tasksData] = await Promise.all([
          cachedApiRequest<AnalyticsSummary>('/analytics/summary').catch(() => null),
          cachedApiRequest<StudyRoom[]>('/rooms').catch(() => []),
          cachedApiRequest<Task[]>('/tasks/my').catch(() => []),
        ]);

        if (active) {
          if (analyticsData) setAnalytics(analyticsData);
          if (roomsData) setRooms(roomsData);
          if (tasksData) setTasks(tasksData);
        }
      } catch {
        // Handled silently
      }
    }

    loadDashboardData();

    // SWR real-time revalidation listeners (keep UI in sync when revalidation finishes)
    const unsub1 = subscribeToRevalidation<AnalyticsSummary>('/analytics/summary', (data) => {
      if (active && data) setAnalytics(data);
    });
    const unsub2 = subscribeToRevalidation<StudyRoom[]>('/rooms', (data) => {
      if (active && data) setRooms(data);
    });
    const unsub3 = subscribeToRevalidation<Task[]>('/tasks/my', (data) => {
      if (active && data) setTasks(data);
    });

    return () => {
      active = false;
      unsub1();
      unsub2();
      unsub3();
    };
  }, []);

  // Time-based greeting and calm date anchor
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const todayLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }).format(new Date());
    } catch {
      return 'Today';
    }
  }, []);

  // Daily target calculation
  const targetMinutes = profile?.dailyGoalMinutes || 120;
  const todayMinutes = analytics?.todayFocusMinutes ?? 0;
  const remainingMinutes = Math.max(0, targetMinutes - todayMinutes);
  const targetPercent = Math.min(100, Math.round((todayMinutes / targetMinutes) * 100));

  const firstName = user?.name ? user.name.split(' ')[0] : 'there';
  const hasWeeklyData = Boolean(
    analytics?.weeklyTrend && analytics.weeklyTrend.some((d) => d.focusMinutes > 0)
  );

  const handleCopyCode = (code: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success(`Invite code ${code} copied`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleToggleTask = async (task: Task) => {
    const nextStatus = task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED';
    const previousTasks = [...tasks];

    // 1. Instant 0ms optimistic UI update
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );

    // 2. Instant sensory feedback
    if (nextStatus === 'COMPLETED') {
      playTaskCompletionSound();
      triggerConfetti({ particleCount: 50 });
      toast.success('Task completed');
    } else {
      toast.info('Task reopened');
    }

    // 3. Optimistic cache mutation
    mutateApiCache<Task[]>('/tasks/my', (cached) => {
      const base = Array.isArray(cached) && cached.length > 0 ? cached : tasks;
      return base.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t));
    });

    // 4. Background sync with server & rollback on failure
    try {
      const updated = await apiRequest<Task>(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) && cached.length > 0 ? cached : tasks;
        return base.map((t) => (t.id === task.id ? updated : t));
      });
      invalidateApiCache('/analytics/summary');
    } catch (err: any) {
      setTasks(previousTasks);
      mutateApiCache<Task[]>('/tasks/my', (cached) => {
        const base = Array.isArray(cached) && cached.length > 0 ? cached : previousTasks;
        const orig = previousTasks.find((t) => t.id === task.id);
        return orig ? base.map((t) => (t.id === task.id ? orig : t)) : base;
      });
      toast.error(err.message || 'Failed to update task');
    }
  };

  return (
    <AppShell>
      <div className="space-y-10">
        {/* Header strip — calm typographic greeting + two actions, zero banner card */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs text-foreground-muted">{todayLabel}</p>
            <h1 className="text-[1.75rem] sm:text-[2rem] font-medium tracking-[-0.025em] leading-[1.1] text-foreground">
              {greeting}, {firstName}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link href="/rooms">
              <Button variant="secondary" size="md" className="h-9">
                Browse rooms
              </Button>
            </Link>
            <Button variant="primary" size="md" className="h-9" onClick={openCreateRoomModal}>
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>New room</span>
            </Button>
          </div>
        </header>

        {/* Unified telemetry ledger — single hairline seam-grid, no nested cards or icon tiles */}
        <section aria-label="Study metrics">
          <div className="seam-grid grid grid-cols-2 lg:grid-cols-12">
            {/* Daily focus goal meter */}
            <div className="col-span-2 lg:col-span-4 bg-surface px-5 py-5 flex flex-col justify-between gap-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs text-foreground-muted">Daily focus goal</span>
                <span className="font-measured text-xs text-foreground-secondary">
                  {targetPercent}%
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-measured text-[1.75rem] font-medium tracking-[-0.02em] leading-[1.1] text-foreground">
                    {formatMinutes(todayMinutes)}
                  </span>
                  <span className="font-measured text-sm text-foreground-muted">
                    / {formatMinutes(targetMinutes)}
                  </span>
                </div>

                {/* Hairline progress meter animated strictly via scaleX */}
                <div
                  className="h-1 w-full bg-surface-elevated overflow-hidden rounded-[2px]"
                  role="progressbar"
                  aria-valuenow={targetPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Daily focus goal progress"
                >
                  <div
                    className="h-full w-full bg-accent origin-left transition-transform duration-300 ease-out motion-reduce:transition-none"
                    style={{ transform: `scaleX(${targetPercent / 100})` }}
                  />
                </div>
              </div>

              <p className="text-xs text-foreground-secondary">
                {targetPercent >= 100
                  ? 'Daily goal reached'
                  : `${formatMinutes(remainingMinutes)} remaining today`}
              </p>
            </div>

            {/* Streak */}
            <div className="lg:col-span-2 bg-surface px-5 py-5 flex flex-col justify-between gap-3">
              <span className="text-xs text-foreground-muted">Streak</span>
              <div className="flex items-baseline gap-1.5">
                <span className="font-measured text-[1.75rem] font-medium tracking-[-0.02em] leading-[1.1] text-foreground">
                  {analytics?.currentStreakDays ?? 0}
                </span>
                <span className="text-xs text-foreground-muted">
                  {(analytics?.currentStreakDays ?? 0) === 1 ? 'day' : 'days'}
                </span>
              </div>
              <p className="text-xs text-foreground-muted">Consecutive active</p>
            </div>

            {/* Focus this week */}
            <div className="lg:col-span-2 bg-surface px-5 py-5 flex flex-col justify-between gap-3">
              <span className="text-xs text-foreground-muted">This week</span>
              <span className="font-measured text-[1.75rem] font-medium tracking-[-0.02em] leading-[1.1] text-foreground">
                {formatMinutes(analytics?.weekFocusMinutes ?? 0)}
              </span>
              <p className="text-xs text-foreground-muted">Total focus logged</p>
            </div>

            {/* Pomodoro cycles */}
            <div className="lg:col-span-2 bg-surface px-5 py-5 flex flex-col justify-between gap-3">
              <span className="text-xs text-foreground-muted">Cycles</span>
              <span className="font-measured text-[1.75rem] font-medium tracking-[-0.02em] leading-[1.1] text-foreground">
                {analytics?.completedPomodorosCount ?? 0}
              </span>
              <p className="text-xs text-foreground-muted">Synced intervals</p>
            </div>

            {/* Tasks completed */}
            <div className="lg:col-span-2 bg-surface px-5 py-5 flex flex-col justify-between gap-3">
              <span className="text-xs text-foreground-muted">Tasks done</span>
              <div className="flex items-baseline gap-1.5">
                <span className="font-measured text-[1.75rem] font-medium tracking-[-0.02em] leading-[1.1] text-foreground">
                  {analytics?.tasksCompletedCount ?? 0}
                </span>
              </div>
              <p className="text-xs text-foreground-muted">
                <span className="font-measured text-foreground-secondary">
                  {analytics?.taskCompletionRate ?? 0}%
                </span>{' '}
                completion
              </p>
            </div>
          </div>
        </section>

        {/* Primary workbench: Active rooms ledger + Pending tasks queue */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Active Study Rooms (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-border">
              <h2 className="text-base font-medium tracking-[-0.01em] text-foreground">
                Your study rooms
              </h2>
              <Link
                href="/rooms"
                className="text-xs font-medium text-accent hover:text-accent-hover hover:underline underline-offset-4 transition-colors duration-150 shrink-0"
              >
                View all
              </Link>
            </div>

            {rooms.length === 0 ? (
              <div className="py-10 px-4 border border-dashed border-border rounded-[6px] text-center space-y-2">
                <p className="text-sm text-foreground">No study rooms joined yet</p>
                <p className="text-xs text-foreground-muted">
                  Create a room or join one with an invite code to start a synchronized session.
                </p>
                <div className="pt-2">
                  <Button size="sm" variant="secondary" onClick={openCreateRoomModal}>
                    Create room
                  </Button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-border-subtle border-b border-border-subtle">
                {rooms.slice(0, 4).map((room) => (
                  <li
                    key={room.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <Link
                          href={`/rooms/${room.id}`}
                          className="text-sm font-medium text-foreground hover:text-accent transition-colors duration-150 truncate"
                        >
                          {room.name}
                        </Link>
                        <span className="text-xs text-foreground-muted">
                          {room.isPrivate ? 'Private' : 'Public'}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-foreground-muted flex-wrap">
                        <span>
                          <span className="font-measured text-foreground-secondary">
                            {room.memberCount || 1}
                          </span>{' '}
                          {(room.memberCount || 1) === 1 ? 'member' : 'members'}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => handleCopyCode(room.inviteCode, e)}
                          className="inline-flex items-center gap-1.5 text-xs text-foreground-secondary hover:text-foreground transition-colors duration-150 cursor-pointer"
                          title="Copy invite code"
                          aria-label={`Copy invite code ${room.inviteCode}`}
                        >
                          <span className="font-measured">{room.inviteCode}</span>
                          {copiedCode === room.inviteCode ? (
                            <Check className="w-3.5 h-3.5 text-cool" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <Link
                      href={`/rooms/${room.id}`}
                      className="shrink-0 inline-flex items-center justify-center gap-1 h-8 px-3 rounded-[6px] text-xs font-medium text-foreground border border-border-strong bg-surface hover:bg-surface-elevated transition-[background-color,border-color] duration-150"
                    >
                      <span>Enter</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-foreground-muted" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Pending Tasks Queue (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-border">
              <h2 className="text-base font-medium tracking-[-0.01em] text-foreground">
                Pending tasks
              </h2>
              <Link
                href="/tasks"
                className="text-xs font-medium text-accent hover:text-accent-hover hover:underline underline-offset-4 transition-colors duration-150 shrink-0"
              >
                Manage all
              </Link>
            </div>

            {tasks.length === 0 ? (
              <div className="py-10 px-4 border border-dashed border-border rounded-[6px] text-center space-y-1.5">
                <p className="text-sm text-foreground">Queue is clear</p>
                <p className="text-xs text-foreground-muted">
                  No pending action items assigned to you.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border-subtle border-b border-border-subtle">
                {tasks.slice(0, 5).map((task) => {
                  const isDone = task.status === 'COMPLETED';
                  const priority = PRIORITY_META[task.priority] ?? PRIORITY_META.MEDIUM;

                  return (
                    <li
                      key={task.id}
                      className="py-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task)}
                          className="mt-0.5 text-foreground-muted hover:text-accent transition-colors duration-150 shrink-0 cursor-pointer"
                          aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                          title={isDone ? 'Mark incomplete' : 'Mark completed'}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4 text-cool" aria-hidden="true" />
                          ) : (
                            <Circle className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>

                        <span
                          className={`text-sm leading-[1.4] break-words min-w-0 ${
                            isDone
                              ? 'line-through text-foreground-muted'
                              : 'text-foreground'
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>

                      <span className={`text-xs shrink-0 pt-0.5 ${priority.className}`}>
                        {priority.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Weekly Focus Velocity — calm full-width instrument band */}
        <section className="space-y-5 pt-2">
          <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-border">
            <div className="space-y-1">
              <h2 className="text-base font-medium tracking-[-0.01em] text-foreground">
                Weekly focus velocity
              </h2>
              <p className="text-xs text-foreground-muted">
                Minutes recorded per day
              </p>
            </div>

            <div className="flex items-baseline gap-5 shrink-0">
              {analytics && (
                <span className="hidden sm:inline font-measured text-xs text-foreground-secondary">
                  {formatMinutes(analytics.weekFocusMinutes ?? 0)} total
                </span>
              )}
              <Link
                href="/analytics"
                className="text-xs font-medium text-accent hover:text-accent-hover hover:underline underline-offset-4 transition-colors duration-150"
              >
                Full analytics
              </Link>
            </div>
          </div>

          <div className="h-56 w-full">
            {hasWeeklyData && analytics?.weeklyTrend ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.weeklyTrend}
                  margin={{ top: 8, right: 4, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="var(--border-subtle)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="day"
                    stroke="var(--text-muted)"
                    fontSize={12}
                    tickLine={false}
                    axisLine={{ stroke: 'var(--border-base)' }}
                  />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    unit="m"
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--bg-elevated)', opacity: 0.45 }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                      boxShadow: 'none',
                    }}
                    labelStyle={{
                      color: 'var(--text-secondary)',
                      fontWeight: 500,
                      marginBottom: '2px',
                    }}
                    itemStyle={{
                      color: 'var(--text-primary)',
                      fontFamily: 'var(--font-mono)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                    formatter={(val: any) => [`${val}m`, 'Focus']}
                  />
                  <Bar
                    dataKey="focusMinutes"
                    fill="var(--cool)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={44}
                    activeBar={{ fill: 'var(--accent)' }}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center gap-1.5 border border-dashed border-border rounded-[6px] text-center px-4">
                <p className="text-sm text-foreground">No sessions logged this week</p>
                <p className="text-xs text-foreground-muted">
                  Complete a Pomodoro cycle inside any room to populate your velocity chart.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
