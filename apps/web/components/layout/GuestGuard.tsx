'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '../../stores/authStore';
import { Loader2 } from 'lucide-react';

interface GuestGuardProps {
  children: React.ReactNode;
}

export const GuestGuard: React.FC<GuestGuardProps> = ({ children }) => {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (mounted && (user || isAuthenticated)) {
      router.replace('/dashboard');
    }
  }, [mounted, user, isAuthenticated, router]);

  // While mounting (hydration safety), verifying initial session, or redirecting authenticated users
  if (!mounted || user || isAuthenticated || (!isInitialized && isLoading)) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-5 h-5 text-accent animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <p className="text-sm text-foreground-secondary">
          Connecting to StudyFlow…
        </p>
      </div>
    );
  }

  return <>{children}</>;
};
