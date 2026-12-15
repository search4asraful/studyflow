'use client';

import React from 'react';
import { cn } from '../../lib/utils';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, children, disabled, ...props }, ref) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-[background-color,border-color,color,transform] duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50 disabled:pointer-events-none active:translate-y-px cursor-pointer';

    const variants = {
      primary:
        'bg-accent hover:bg-accent-hover text-accent-contrast font-medium border border-accent hover:border-accent-hover',
      secondary:
        'bg-surface-elevated hover:bg-surface-subtle text-foreground border border-border-strong',
      outline:
        'bg-surface border border-border-strong hover:border-accent hover:bg-surface-elevated text-foreground',
      ghost:
        'hover:bg-surface-elevated text-foreground-secondary hover:text-foreground',
      danger:
        'bg-red-500/15 hover:bg-red-500/25 text-red-700 dark:text-red-300 border border-red-500/30 font-medium',
    };

    const sizes = {
      sm: 'text-xs px-3 py-1.5 rounded-[6px] gap-1.5',
      md: 'text-sm px-4 py-2 rounded-[6px] gap-2',
      lg: 'text-sm px-5 py-2.5 rounded-[6px] gap-2',
    };

    return (
      <button
        ref={ref}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
