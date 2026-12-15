'use client';

import {
  Command,
  LayoutGrid,
  LineChart,
  Radio,
  Timer,
  Users2,
} from 'lucide-react';
import React from 'react';

export const LandingFeatures: React.FC = () => {
  const features = [
    {
      icon: Timer,
      title: 'Authoritative synchronized Pomodoro',
      badge: 'Zero drift',
      description:
        'The backend server acts as the single authoritative clock. Survives reloads and disconnections without losing a second.',
    },
    {
      icon: Radio,
      title: 'Ephemeral socket-only live chat',
      badge: 'Meeting style',
      description:
        'Room chat and live activity broadcast over WebSockets with in-memory session handling and zero database clutter.',
    },
    {
      icon: LayoutGrid,
      title: 'Collaborative Kanban workspace',
      badge: 'Real-time sync',
      description:
        'Backlog, To do, In progress, and Completed columns stay synchronized across every connected teammate.',
    },
    {
      icon: Users2,
      title: 'Live concurrency and presence',
      badge: 'Active roster',
      description:
        'Role-based permissions for Owner, Moderator, and Member with heartbeat-driven active participant tracking.',
    },
    {
      icon: LineChart,
      title: 'Productivity analytics and streaks',
      badge: 'True metrics',
      description:
        'Daily study streaks, focus duration distributions, and weekly trends computed from completed sessions.',
    },
    {
      icon: Command,
      title: 'Spotlight command palette',
      badge: '⌘K shortcut',
      description:
        'Jump to study rooms, trigger timer actions, open tasks, and switch themes directly from the keyboard.',
    },
  ];

  return (
    <section
      id="features"
      className="py-20 sm:py-24 border-b border-border bg-canvas"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="max-w-2xl mb-12">
          <h2 className="text-[clamp(1.75rem,2.8vw+0.5rem,2.5rem)] font-medium tracking-[-0.025em] leading-[1.1] text-foreground">
            Not just another timer. A shared study instrument.
          </h2>
          <p className="text-base text-foreground-secondary mt-4 leading-[1.55] max-w-[54ch]">
            Built with resilient server state, authoritative WebSockets, and ephemeral meeting communication.
          </p>
        </div>

        {/* Single-surface hairline seam grid (Console pattern: 1px rules cut from one panel) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 seam-grid">
          {features.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <div
                key={idx}
                className="bg-surface hover:bg-surface-elevated p-6 sm:p-7 flex flex-col justify-between transition-colors duration-150 min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-6">
                    <Icon className="w-5 h-5 text-cool shrink-0" aria-hidden="true" />
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-medium text-foreground-muted">
                        {feature.badge}
                      </span>
                      <span className="font-measured text-xs text-cool">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-medium text-foreground tracking-[-0.015em] leading-snug">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-foreground-secondary mt-2.5 leading-[1.55]">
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
