'use client';

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import {
    Activity,
    ArrowRight,
    CheckCircle2,
    Clock,
    Layers,
    Pause,
    Play,
    Radio,
    RotateCcw,
    ShieldCheck,
    Sparkles,
    Volume2,
    Zap,
} from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useRef, useState } from 'react';
import { playTaskCompletionSound } from '../../lib/audio';
import { triggerConfetti } from '../../lib/confetti';
import { cn } from '../../lib/utils';
import { useAuthStore } from '../../stores/authStore';
import { Button } from '../ui/Button';

export const LandingHero: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isUserLoggedIn = Boolean(user) || isAuthenticated;

  // Interactive Live Pomodoro Simulator
  const [simSeconds, setSimSeconds] = useState(1500); // 25:00
  const [simRunning, setSimRunning] = useState(false);
  const [simPhase, setSimPhase] = useState<'FOCUS' | 'SHORT_BREAK'>('FOCUS');
  const [simTasks, setSimTasks] = useState([
    { id: 1, text: 'Authoritative WebSocket Pomodoro synchronization', completed: true },
    { id: 2, text: 'Ephemeral socket-only live chat & room activity', completed: true },
    { id: 3, text: 'Distributed concurrency & presence heartbeat', completed: false },
  ]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (simRunning && simSeconds > 0) {
      interval = setInterval(() => {
        setSimSeconds((s) => s - 1);
      }, 1000);
    } else if (simRunning && simSeconds === 0) {
      setSimRunning(false);
      triggerConfetti();
    }
    return () => clearInterval(interval);
  }, [simRunning, simSeconds]);

  const toggleTask = (id: number) => {
    setSimTasks((tasks) =>
      tasks.map((t) => {
        if (t.id === id) {
          const next = !t.completed;
          if (next) {
            triggerConfetti({ particleCount: 35 });
            playTaskCompletionSound();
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

  // GSAP Choreographed Master Entrance Animation
  useGSAP(
    () => {
      if (!containerRef.current) return;
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      const el = containerRef.current;
      const badge = el.querySelector('.hero-badge');
      const titleLines = el.querySelectorAll('.hero-title-line');
      const subtext = el.querySelector('.hero-subtext');
      const ctas = el.querySelector('.hero-cta');
      const featurePills = el.querySelector('.hero-feature-pills');
      const previewCard = el.querySelector('.hero-preview-card');

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

      if (badge) {
        tl.fromTo(
          badge,
          { y: -16, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45 }
        );
      }

      tl.fromTo(
          titleLines,
          { y: 36, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.7, stagger: 0.1 }
        )
        .fromTo(
          subtext,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6 },
          '-=0.4'
        )
        .fromTo(
          ctas,
          { y: 15, opacity: 0, scale: 0.96 },
          { y: 0, opacity: 1, scale: 1, duration: 0.5 },
          '-=0.3'
        )
        .fromTo(
          featurePills,
          { opacity: 0, y: 10 },
          { opacity: 1, y: 0, duration: 0.4 },
          '-=0.2'
        )
        .fromTo(
          previewCard,
          { y: 60, opacity: 0, scale: 0.95 },
          { y: 0, opacity: 1, scale: 1, duration: 0.9, ease: 'power2.out' },
          '-=0.3'
        );
    },
    { dependencies: [] }
  );

  return (
    <section
      ref={containerRef}
      className="relative pt-10 pb-16 md:pt-16 md:pb-24 overflow-x-clip selection:bg-accent selection:text-accent-contrast"
    >
      {/* Subtle Ambient Accent Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] sm:w-[820px] h-[420px] bg-accent/12 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center relative z-10">
        {/* Hero Title — single weight, single colour, tight display tracking */}
        <h1 className="text-[clamp(2.5rem,5.2vw+0.75rem,4.5rem)] font-bold tracking-[-0.03em] text-foreground max-w-4xl mx-auto leading-[1.06]">
          <span className="hero-title-line block">Make every study</span>
          <span className="hero-title-line block">session count.</span>
        </h1>

        {/* Hero Subtext — restrained measure (<= 60ch) */}
        <p className="hero-subtext text-base sm:text-lg text-foreground-secondary max-w-xl mx-auto mt-5 leading-relaxed font-normal">
          Synchronized Pomodoro timers, shared task boards, and live room chat built to keep study groups in step without clock drift.
        </p>

        {/* CTAs */}
        <div className="hero-cta flex flex-col sm:flex-row items-center justify-center gap-3 mt-7">
          <Link href={isUserLoggedIn ? '/dashboard' : '/register'}>
            <Button
              size="lg"
              className="gap-2 px-7 py-3 text-sm sm:text-base font-semibold shadow-lg shadow-accent/20 hover:shadow-accent/35 active:scale-[0.98]"
            >
              {isUserLoggedIn ? 'Enter Dashboard Workspace' : 'Start Studying Free'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
          <a href="#features">
            <Button
              variant="outline"
              size="lg"
              className="px-6 py-3 text-sm sm:text-base text-foreground-secondary hover:text-foreground hover:bg-surface-elevated"
            >
              Explore Features
            </Button>
          </a>
        </div>

        {/* Calm capability list — no dots, no mono clutter */}
        <div className="hero-feature-pills flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-6 text-xs text-foreground-muted">
          <span className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-accent" />
            Authoritative server ticker
          </span>
          <span className="flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-accent" />
            Ephemeral socket stream
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
            Zero DB activity storage
          </span>
        </div>

        {/* Interactive Product Showcase Card (Live Simulator) */}
        <div className="hero-preview-card mt-10 max-w-4xl mx-auto card-glass p-5 sm:p-6 shadow-2xl relative border-border rounded-3xl bg-surface/95 backdrop-blur-2xl">
          {/* Clean Top Bar (no fake OS window dots) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/70 mb-5 gap-3">
            <div className="flex items-center gap-2.5 text-xs text-foreground-muted">
              <Radio className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>Active room</span>
              <span className="font-mono text-accent font-semibold bg-accent-muted px-2 py-0.5 rounded-md">
                SD3ASTRO
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs text-foreground-secondary bg-surface-elevated border border-border px-2.5 py-1 rounded-full font-medium tabular-nums">
                3 peers connected
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center text-left">
            {/* Interactive Pomodoro Mini Display */}
            <div className="md:col-span-5 flex flex-col items-center justify-center p-5 card-subtle rounded-2xl relative border-border/80 bg-surface-subtle/60">
              <div className="flex items-center gap-1.5 mb-2">
                <button
                  type="button"
                  onClick={() => handleSimPhaseChange('FOCUS')}
                  className={cn(
                    'text-xs font-medium px-3 py-1 rounded-lg border transition-[background-color,border-color,color] duration-150 cursor-pointer',
                    simPhase === 'FOCUS'
                      ? 'bg-accent text-accent-contrast border-accent shadow-xs'
                      : 'text-foreground-secondary border-border hover:text-foreground hover:bg-surface-elevated'
                  )}
                >
                  Focus (25m)
                </button>
                <button
                  type="button"
                  onClick={() => handleSimPhaseChange('SHORT_BREAK')}
                  className={cn(
                    'text-xs font-medium px-3 py-1 rounded-lg border transition-[background-color,border-color,color] duration-150 cursor-pointer',
                    simPhase === 'SHORT_BREAK'
                      ? 'bg-accent text-accent-contrast border-accent shadow-xs'
                      : 'text-foreground-secondary border-border hover:text-foreground hover:bg-surface-elevated'
                  )}
                >
                  Break (5m)
                </button>
              </div>

              {/* Digital Timer Face */}
              <div className="text-4xl sm:text-5xl font-mono font-bold text-foreground my-3 tracking-tight tabular-nums leading-none">
                {formatSimTime(simSeconds)}
              </div>

              {/* Interactive Controls */}
              <div className="flex items-center gap-2 mt-2">
                <Button
                  size="sm"
                  variant={simRunning ? 'secondary' : 'primary'}
                  onClick={() => setSimRunning(!simRunning)}
                  className="gap-1.5 text-xs px-4 rounded-xl shadow-xs font-semibold"
                >
                  {simRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Start Focus
                    </>
                  )}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setSimRunning(false);
                    setSimSeconds(simPhase === 'FOCUS' ? 1500 : 300);
                  }}
                  className="p-2 rounded-lg text-foreground-muted hover:text-foreground hover:bg-surface-elevated transition-colors cursor-pointer"
                  title="Reset timer"
                  aria-label="Reset timer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTaskCompletionSound();
                    triggerConfetti({ particleCount: 30 });
                  }}
                  className="p-2 rounded-lg text-foreground-muted hover:text-accent hover:bg-surface-elevated transition-colors cursor-pointer"
                  title="Test notification chime"
                  aria-label="Test notification chime"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-foreground-muted mt-3 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Cycle 1 of 4</span>
                <span className="text-border" aria-hidden="true">/</span>
                <span className="text-foreground-secondary">1s server heartbeat</span>
              </div>
            </div>

            {/* Collaborative Tasks Interactive Demo */}
            <div className="md:col-span-7 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Layers className="w-4 h-4 text-accent" />
                  Live task board
                </span>
                <span className="text-xs text-accent font-medium px-2.5 py-0.5 rounded-full bg-accent-muted border border-accent/25 tabular-nums">
                  {simTasks.filter((t) => t.completed).length}/{simTasks.length} completed
                </span>
              </div>

              <div className="space-y-2">
                {simTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTask(t.id)}
                    className={cn(
                      'w-full text-left p-3 rounded-xl border flex items-center justify-between text-sm cursor-pointer transition-[background-color,border-color,opacity] duration-150',
                      t.completed
                        ? 'opacity-70 bg-surface-subtle/40 border-border-subtle'
                        : 'bg-surface-subtle/90 border-border hover:border-accent/50'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-3">
                      <CheckCircle2
                        className={cn(
                          'w-4 h-4 shrink-0 transition-colors',
                          t.completed ? 'text-accent' : 'text-foreground-muted'
                        )}
                      />
                      <span
                        className={cn(
                          'truncate text-sm',
                          t.completed
                            ? 'line-through text-foreground-muted'
                            : 'text-foreground font-medium'
                        )}
                      >
                        {t.text}
                      </span>
                    </div>

                    <span
                      className={cn(
                        'text-xs px-2 py-0.5 rounded-md shrink-0 font-medium',
                        t.completed
                          ? 'bg-surface-elevated text-foreground-secondary border border-border'
                          : 'bg-accent-muted text-accent border border-accent/30'
                      )}
                    >
                      {t.completed ? 'Done' : 'Active'}
                    </span>
                  </button>
                ))}
              </div>

              <p className="text-xs text-foreground-muted pt-1 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Interactive preview: select any task to toggle completion and chime.</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
