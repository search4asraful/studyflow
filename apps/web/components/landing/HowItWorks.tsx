'use client';

import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { Button } from '../ui/Button';
import { useAuthStore } from '../../stores/authStore';

export const HowItWorks: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isUserLoggedIn = Boolean(user) || isAuthenticated;

  const steps = [
    {
      step: '01',
      title: 'Create or join a study room',
      description:
        'Configure Focus, Short Break, and Long Break durations or join teammates with an 8-character invite code.',
      detail: 'Instant room code generation',
    },
    {
      step: '02',
      title: 'Focus with authoritative timers',
      description:
        'The host starts the countdown. Every connected participant sees the exact same phase and remaining seconds.',
      detail: 'Survives reloads and reconnects',
    },
    {
      step: '03',
      title: 'Collaborate and track progress',
      description:
        'Move shared tasks across the board and chat live. Completed focus blocks record straight into your analytics.',
      detail: 'Automatic streak calculation',
    },
  ];

  return (
    <section
      id="how-it-works"
      className="py-20 sm:py-24 bg-canvas"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="max-w-2xl mb-12">
          <h2 className="text-[clamp(1.75rem,2.8vw+0.5rem,2.5rem)] font-medium tracking-[-0.025em] leading-[1.1] text-foreground">
            How StudyFlow works
          </h2>
          <p className="text-base text-foreground-secondary mt-3 leading-[1.55]">
            Synchronized focus, shared tasks, and clear session records.
          </p>
        </div>

        {/* Console Audit Trail — ruled ledger rows (no bottom border on last item) */}
        <ol className="border-t border-border divide-y divide-border">
          {steps.map((item) => (
            <li
              key={item.step}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 py-7 sm:py-8 items-baseline hover:bg-surface/60 transition-colors duration-150 px-2 sm:px-4"
            >
              <div className="md:col-span-2">
                <span className="font-measured text-2xl sm:text-3xl font-normal text-cool tracking-[-0.03em]">
                  {item.step}
                </span>
              </div>

              <div className="md:col-span-6 min-w-0">
                <h3 className="text-lg font-medium text-foreground tracking-[-0.015em] leading-snug">
                  {item.title}
                </h3>
                <p className="text-sm sm:text-[15px] text-foreground-secondary mt-2 leading-[1.55] max-w-[54ch]">
                  {item.description}
                </p>
              </div>

              <div className="md:col-span-4 md:text-right">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground-secondary">
                  <Check className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                  <span>{item.detail}</span>
                </span>
              </div>
            </li>
          ))}
        </ol>

        {/* Closing Action Band */}
        <div className="mt-16 border border-border rounded-[10px] bg-surface p-7 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="text-left min-w-0">
            <h3 className="text-xl sm:text-2xl font-medium text-foreground tracking-[-0.02em]">
              Ready to keep your group in sync?
            </h3>
            <p className="text-sm sm:text-base text-foreground-secondary mt-2 max-w-[52ch] leading-[1.55]">
              Start a room and track focused study sessions with your team.
            </p>
          </div>
          <Link href={isUserLoggedIn ? '/dashboard' : '/register'} className="w-full sm:w-auto shrink-0">
            <Button
              size="lg"
              className="w-full sm:w-auto gap-2 px-6 py-3 text-sm font-medium rounded-[6px]"
            >
              <span>{isUserLoggedIn ? 'Enter workspace' : 'Create free account'}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
};
