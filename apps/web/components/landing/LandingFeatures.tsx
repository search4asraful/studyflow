'use client';

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import {
    Command,
    LayoutGrid,
    LineChart,
    Radio,
    Timer,
    Users2
} from 'lucide-react';
import React, { useRef } from 'react';

export const LandingFeatures: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  const features = [
    {
      icon: Timer,
      title: 'Authoritative Synchronized Pomodoro',
      badge: 'Zero drift',
      description:
        'The backend server acts as the single authoritative source of truth. Survives client reloads, disconnections, and process interruptions without losing a single second.',
    },
    {
      icon: Radio,
      title: 'Ephemeral Socket-Only Live Chat',
      badge: 'Meeting style',
      description:
        'Real-time meeting chat and live room activities are broadcast instantly over WebSockets. Clean in-memory session management with zero persistent database clutter.',
    },
    {
      icon: LayoutGrid,
      title: 'Collaborative Kanban Task Workspace',
      badge: 'Real-time sync',
      description:
        'Backlog, To Do, In Progress, and Completed columns. Tasks update across all connected teammates simultaneously with instant drag-and-drop feedback.',
    },
    {
      icon: Users2,
      title: 'Live Concurrency & Heartbeat Presence',
      badge: 'Active roster',
      description:
        'Role-based permissions (Owner, Moderator, Member), heartbeat-driven active participant tracking, and synchronized room entrance and exit notices.',
    },
    {
      icon: LineChart,
      title: 'Productivity Analytics & Habit Streaks',
      badge: 'True metrics',
      description:
        'True daily study streaks, focus duration distributions, and weekly trend graphs computed directly from completed focus sessions.',
    },
    {
      icon: Command,
      title: 'Spotlight Quick Command Palette',
      badge: '⌘K hotkey',
      description:
        'Search study rooms, trigger timer controls, jump to tasks, and toggle themes in milliseconds with full keyboard accessibility.',
    },
  ];

  useGSAP(
    () => {
      if (!containerRef.current) return;
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      const cards = containerRef.current.querySelectorAll('.feature-card');

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              gsap.fromTo(
                cards,
                { y: 35, opacity: 0 },
                {
                  y: 0,
                  opacity: 1,
                  duration: 0.6,
                  stagger: 0.08,
                  ease: 'power2.out',
                }
              );
              observer.disconnect();
            }
          });
        },
        { threshold: 0.15 }
      );

      observer.observe(containerRef.current);

      return () => observer.disconnect();
    },
    { dependencies: [] }
  );

  return (
    <section
      id="features"
      ref={containerRef}
      className="py-20 sm:py-24 border-t border-border-subtle bg-canvas transition-colors duration-200 relative overflow-x-clip"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
        <div className="max-w-2xl mb-14">
          <h2 className="text-[clamp(1.875rem,3vw+0.75rem,2.75rem)] font-bold tracking-[-0.02em] leading-[1.12] text-foreground">
            Not just another timer. A shared digital workspace.
          </h2>
          <p className="text-base text-foreground-secondary mt-4 leading-relaxed font-normal max-w-xl">
            Built with resilient distributed state management, authoritative WebSockets,
            and privacy-first ephemeral meeting communication.
          </p>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <div
                key={idx}
                className="feature-card card-interactive p-6 flex flex-col justify-between group hover:border-accent/50 rounded-2xl bg-surface/90 relative"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-border flex items-center justify-center text-accent group-hover:bg-accent-muted group-hover:border-accent/40 transition-colors duration-150">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-surface-elevated text-foreground-secondary border border-border">
                      {feature.badge}
                    </span>
                  </div>

                  <h3 className="text-base sm:text-[17px] font-semibold text-foreground tracking-[-0.01em] group-hover:text-accent transition-colors leading-snug">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-foreground-secondary mt-2.5 leading-relaxed font-normal">
                    {feature.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
