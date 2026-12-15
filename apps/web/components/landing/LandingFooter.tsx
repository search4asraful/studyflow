'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export const LandingFooter: React.FC = () => {
  return (
    <footer className="border-t border-border bg-canvas transition-colors duration-150">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Ruled Mast Grid (exact existing content, zero added items) */}
        <div className="grid grid-cols-1 md:grid-cols-12 border-x border-border">
          {/* Brand & Description */}
          <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-7">
            <Link href="/" className="inline-flex items-center gap-4 group w-fit">
              <img
                src="/studyflow.png"
                alt="StudyFlow logo"
                className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
              />
              <span className="font-medium text-3xl sm:text-4xl tracking-[-0.03em] text-foreground leading-none">
                StudyFlow
              </span>
            </Link>

            <p className="text-sm sm:text-[15px] text-foreground-secondary leading-[1.55] max-w-[46ch]">
              Real-time synchronized Pomodoro sessions, collaborative Kanban tasks, and ephemeral live room chat.
            </p>
          </div>

          {/* Ruled Link Ledger */}
          <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-border flex flex-col divide-y divide-border bg-surface-subtle">
            <Link
              href="/credits"
              className="flex-1 flex items-center justify-between gap-4 px-7 sm:px-8 py-5 text-sm font-medium text-foreground-secondary hover:text-foreground hover:bg-surface transition-colors duration-150 group"
            >
              <span>Credits and architecture</span>
              <ArrowUpRight
                className="w-4 h-4 text-foreground-muted group-hover:text-accent transition-colors shrink-0"
                aria-hidden="true"
              />
            </Link>

            <a
              href="https://github.com/search4asraful/studyflow"
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-between gap-4 px-7 sm:px-8 py-5 text-sm font-medium text-foreground-secondary hover:text-foreground hover:bg-surface transition-colors duration-150 group"
            >
              <span className="inline-flex items-center gap-2.5">
                <svg
                  className="w-4 h-4 fill-current text-foreground-muted group-hover:text-foreground transition-colors"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                  />
                </svg>
                <span>GitHub</span>
              </span>
              <ArrowUpRight
                className="w-4 h-4 text-foreground-muted group-hover:text-accent transition-colors shrink-0"
                aria-hidden="true"
              />
            </a>
          </div>
        </div>

        {/* Bottom Attribution Strip */}
        <div className="border-x border-t border-border px-7 sm:px-10 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-foreground-muted bg-surface-subtle/50">
          <p>
            Engineered by <span className="text-foreground font-medium">Group Astro</span>, ECSE Department Section D
          </p>
          <p>© 2026 StudyFlow. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};
