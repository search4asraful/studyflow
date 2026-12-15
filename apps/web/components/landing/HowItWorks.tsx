'use client';

import React, { useRef } from 'react';
import { PlusCircle, PlayCircle, BarChart3, ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { Button } from '../ui/Button';
import { useAuthStore } from '../../stores/authStore';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

export const HowItWorks: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isUserLoggedIn = Boolean(user) || isAuthenticated;

  const steps = [
    {
      step: '01',
      title: 'Create or Join a Study Room',
      description:
        'Set up a public or private study room with customized Pomodoro durations (Focus, Short Break, Long Break) or join teammates with an 8-character invite code.',
      icon: PlusCircle,
      detail: 'Instant room generation with zero login friction',
    },
    {
      step: '02',
      title: 'Focus with Authoritative Timers',
      description:
        'The host starts the countdown. Every connected participant sees the exact same remaining time, phase changes, and cycles without clock drift.',
      icon: PlayCircle,
      detail: 'Survives network drops & reloads with authoritative backend state',
    },
    {
      step: '03',
      title: 'Collaborate & Track Progress',
      description:
        'Organize shared tasks on the collaborative board and chat live. As sessions complete, StudyFlow records your focused minutes and builds analytics.',
      icon: BarChart3,
      detail: 'Automatic study streak calculations & weekly focus breakdown',
    },
  ];

  useGSAP(
    () => {
      if (!containerRef.current) return;
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      const stepCards = containerRef.current.querySelectorAll('.step-card');
      gsap.fromTo(
        stepCards,
        { y: 30, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.6,
          stagger: 0.12,
          ease: 'power2.out',
        }
      );
    },
    { dependencies: [] }
  );

  return (
    <section
      id="how-it-works"
      ref={containerRef}
      className="py-20 sm:py-24 border-t border-border-subtle bg-canvas transition-colors duration-200 relative overflow-x-clip"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
        <div className="max-w-2xl mb-14">
          <h2 className="text-[clamp(1.875rem,3vw+0.75rem,2.75rem)] font-bold tracking-[-0.02em] leading-[1.12] text-foreground">
            How StudyFlow Works
          </h2>
          <p className="text-base text-foreground-secondary mt-3 leading-relaxed font-normal">
            Synchronized focus. Collaborative tasks. Zero distraction.
          </p>
        </div>

        {/* 3 Step Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {steps.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="step-card card-interactive p-6 sm:p-7 relative flex flex-col justify-between group rounded-2xl bg-surface/90 border border-border hover:border-accent/50"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span className="text-3xl font-mono font-bold text-accent/85 group-hover:text-accent transition-colors tabular-nums tracking-tight">
                      {item.step}
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-border flex items-center justify-center text-foreground group-hover:border-accent/40 group-hover:text-accent transition-colors duration-150">
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>

                  <h3 className="text-base sm:text-[17px] font-semibold text-foreground tracking-[-0.01em] mb-2.5 group-hover:text-accent transition-colors leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-sm text-foreground-secondary leading-relaxed font-normal">
                    {item.description}
                  </p>
                </div>

                <div className="mt-6 pt-3.5 border-t border-border-subtle flex items-center gap-2 text-xs text-foreground-secondary font-medium">
                  <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="truncate">{item.detail}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Call to Action Card */}
        <div className="mt-14 card-glass p-7 sm:p-10 rounded-3xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 border-border bg-surface/95 shadow-xl">
          <div className="text-left">
            <h3 className="text-xl sm:text-2xl font-semibold text-foreground tracking-[-0.018em]">
              Ready to elevate your study routine?
            </h3>
            <p className="text-sm text-foreground-secondary mt-1.5 max-w-lg leading-relaxed">
              Join students and engineering teams staying focused and accountable with StudyFlow.
            </p>
          </div>
          <Link href={isUserLoggedIn ? '/dashboard' : '/register'} className="w-full sm:w-auto shrink-0">
            <Button
              size="lg"
              className="w-full sm:w-auto gap-2 px-7 py-3 text-sm font-semibold shadow-md shadow-accent/20 active:scale-[0.98]"
            >
              <span>{isUserLoggedIn ? 'Enter Dashboard' : 'Create Free Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
};
