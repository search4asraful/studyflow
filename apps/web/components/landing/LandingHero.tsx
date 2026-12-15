'use client';

import {
  ArrowRight,
  Check,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { playTaskCompletionSound } from '../../lib/audio';
import { triggerConfetti } from '../../lib/confetti';
import { cn } from '../../lib/utils';
import { useAuthStore } from '../../stores/authStore';
import { Button } from '../ui/Button';
import { HeroAmbientCanvas } from './HeroAmbientCanvas';

export const LandingHero: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isUserLoggedIn = Boolean(user) || isAuthenticated;

  // Interactive Live Pomodoro Simulator (client preview)
  const [simSeconds, setSimSeconds] = useState(1500);
  const [simRunning, setSimRunning] = useState(false);
  const [simPhase, setSimPhase] = useState<'FOCUS' | 'SHORT_BREAK'>('FOCUS');
  const [simTasks, setSimTasks] = useState([
    { id: 1, text: 'Authoritative WebSocket Pomodoro synchronization', completed: true },
    { id: 2, text: 'Ephemeral socket-only live chat and room activity', completed: true },
    { id: 3, text: 'Distributed concurrency and presence heartbeat', completed: false },
  ]);

  const totalPhaseSeconds = simPhase === 'FOCUS' ? 1500 : 300;
  const completedCount = simTasks.filter((t) => t.completed).length;

  useEffect(() => {
    let interval: NodeJS.Timeout | undefined;
    if (simRunning && simSeconds > 0) {
      interval = setInterval(() => {
        setSimSeconds((s) => s - 1);
      }, 1000);
    } else if (simRunning && simSeconds === 0) {
      setSimRunning(false);
      triggerConfetti();
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [simRunning, simSeconds]);

  const toggleTask = (id: number) => {
    setSimTasks((tasks) =>
      tasks.map((t) => {
        if (t.id === id) {
          const next = !t.completed;
          if (next) {
            triggerConfetti({ particleCount: 35 });
            playTaskCompletionSound(undefined, true);
          }
          return { ...t, completed: next };
        }
        return t;
      })
    );
  };

  const handleSimPhaseChange = (phase: 'FOCUS' | 'SHORT_BREAK') => {
    setSimPhase(phase);
    setSimRunning(false);
    setSimSeconds(phase === 'FOCUS' ? 1500 : 300);
  };

  const formatSimTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <section className="relative min-h-[calc(100svh-4rem)] flex flex-col justify-center py-10 sm:py-14 overflow-hidden border-b border-border bg-canvas">
      <HeroAmbientCanvas active={simRunning} />
      <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6">
        {/* Clean Left-Aligned Editorial Header */}
        <div className="max-w-2xl">
          <h1 className="text-[clamp(2.35rem,4.5vw+0.4rem,3.75rem)] font-medium tracking-[-0.03em] text-foreground leading-[1.05]">
            Make every study session count.
          </h1>

          <p className="text-base sm:text-[17px] text-foreground-secondary mt-4 leading-[1.55] max-w-[52ch]">
            Synchronized Pomodoro rooms, shared task boards, and live chat without clock drift.
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-6">
            <Link href={isUserLoggedIn ? '/dashboard' : '/register'}>
              <Button
                size="lg"
                className="gap-2 px-5 py-2.5 text-sm font-medium rounded-[6px]"
              >
                {isUserLoggedIn ? 'Open workspace' : 'Start studying free'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <a href="#features">
              <Button
                variant="outline"
                size="lg"
                className="px-5 py-2.5 text-sm font-medium rounded-[6px]"
              >
                Explore features
              </Button>
            </a>
          </div>
        </div>

        {/* Live Study Instrument Workbench */}
        <div className="mt-10 sm:mt-12 border border-border rounded-[10px] bg-surface overflow-hidden">
          {/* Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-b border-border bg-surface-subtle text-xs">
            <div className="flex items-center gap-2.5 text-foreground-muted">
              <span>Active room</span>
              <span className="font-measured text-cool bg-cool-muted border border-cool-border px-2 py-0.5 rounded-[4px]">
                SD3ASTRO
              </span>
            </div>

            <div className="flex items-center gap-4 text-foreground-muted">
              <span className="hidden sm:inline">
                Cycle <span className="font-measured text-foreground-secondary">1 / 4</span>
              </span>
              <span className="font-measured text-foreground-secondary">
                3 connected
              </span>
            </div>
          </div>

          {/* Instrument Body */}
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Timer Column */}
            <div className="md:col-span-5 p-6 border-b md:border-b-0 md:border-r border-border flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSimPhaseChange('FOCUS')}
                    className={cn(
                      'text-xs font-medium px-3 py-1 rounded-[4px] border transition-[background-color,border-color,color] duration-150 cursor-pointer',
                      simPhase === 'FOCUS'
                        ? 'bg-cool-muted text-cool border-cool-border'
                        : 'bg-surface-subtle text-foreground-muted border-border hover:text-foreground hover:border-border-strong'
                    )}
                  >
                    Focus 25m
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimPhaseChange('SHORT_BREAK')}
                    className={cn(
                      'text-xs font-medium px-3 py-1 rounded-[4px] border transition-[background-color,border-color,color] duration-150 cursor-pointer',
                      simPhase === 'SHORT_BREAK'
                        ? 'bg-cool-muted text-cool border-cool-border'
                        : 'bg-surface-subtle text-foreground-muted border-border hover:text-foreground hover:border-border-strong'
                    )}
                  >
                    Break 5m
                  </button>
                </div>
              </div>

              <div
                className="font-measured text-5xl sm:text-6xl font-normal text-foreground tracking-[-0.04em] leading-none"
                aria-live="off"
              >
                {formatSimTime(simSeconds)}
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={simRunning ? 'secondary' : 'primary'}
                    onClick={() => setSimRunning(!simRunning)}
                    className="h-9 gap-1.5 px-4 rounded-[6px] text-xs font-medium"
                  >
                    {simRunning ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Start focus
                      </>
                    )}
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimRunning(false);
                      setSimSeconds(totalPhaseSeconds);
                    }}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-[6px] border border-border bg-surface-subtle text-foreground-secondary hover:text-foreground hover:border-border-strong transition-[border-color,color] duration-150 cursor-pointer"
                    title="Reset timer"
                    aria-label="Reset timer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTaskCompletionSound(undefined, true);
                      triggerConfetti({ particleCount: 30 });
                    }}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-[6px] border border-border bg-surface-subtle text-foreground-secondary hover:text-cool hover:border-cool-border transition-[border-color,color] duration-150 cursor-pointer"
                    title="Test notification chime"
                    aria-label="Test notification chime"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Progress hairline (uses transform: scaleX) */}
                <div>
                  <div className="h-1 w-full bg-surface-subtle overflow-hidden rounded-[2px]">
                    <div
                      className="h-full w-full bg-cool origin-left transition-transform duration-300 ease-out"
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(1, simSeconds / totalPhaseSeconds))})`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-foreground-muted mt-2">
                    Authoritative 1s server heartbeat
                  </p>
                </div>
              </div>
            </div>

            {/* Shared Task Ledger */}
            <div className="md:col-span-7 flex flex-col">
              <div className="flex items-center justify-between px-5 py-3 border-b border-border-subtle bg-surface-subtle/50 text-xs">
                <span className="font-medium text-foreground-secondary">
                  Shared task list
                </span>
                <span className="font-measured text-cool">
                  {completedCount}/{simTasks.length} done
                </span>
              </div>

              <ul className="divide-y divide-border-subtle">
                {simTasks.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => toggleTask(t.id)}
                      className="w-full text-left px-5 py-4 flex items-center justify-between gap-4 hover:bg-surface-elevated transition-colors duration-150 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'w-4 h-4 rounded-[4px] border inline-flex items-center justify-center shrink-0 transition-colors',
                            t.completed
                              ? 'bg-accent border-accent text-accent-contrast'
                              : 'border-border-strong bg-surface-subtle'
                          )}
                          aria-hidden="true"
                        >
                          {t.completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                        </span>
                        <span
                          className={cn(
                            'text-sm leading-snug',
                            t.completed
                              ? 'line-through text-foreground-muted'
                              : 'text-foreground'
                          )}
                        >
                          {t.text}
                        </span>
                      </div>

                      <span
                        className={cn(
                          'text-xs font-medium shrink-0',
                          t.completed ? 'text-foreground-muted' : 'text-accent'
                        )}
                      >
                        {t.completed ? 'Done' : 'Active'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              <div className="mt-auto px-5 py-3 border-t border-border-subtle text-xs text-foreground-muted">
                Click any task to toggle completion and test the chime.
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
