'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import { CreateRoomModal } from '../rooms/CreateRoomModal';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { MobileNav } from './MobileNav';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface AppShellProps {
  children: React.ReactNode;
  fullWidth?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({ children, fullWidth = false }) => {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const isCreateRoomModalOpen = useUIStore((s) => s.isCreateRoomModalOpen);
  const closeCreateRoomModal = useUIStore((s) => s.closeCreateRoomModal);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (mounted && isInitialized && !isLoading && !user) {
      router.push('/login');
    }
  }, [mounted, isInitialized, isLoading, user, router]);

  // Show calm loading state while mounting (SSR match) or verifying auth when user is not cached
  if (!mounted || (!user && (isLoading || !isInitialized))) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-5 h-5 text-accent animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <p className="text-sm text-foreground-secondary">
          Connecting to StudyFlow…
        </p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div
      className={cn(
        'min-h-screen bg-canvas text-foreground flex flex-col transition-colors duration-150',
        fullWidth && 'h-screen overflow-hidden'
      )}
    >
      <Navbar variant="admin" />
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar />
        <div className="flex-1 md:pl-56 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <main
            className={
              fullWidth
                ? 'flex-1 p-0 sm:p-2 md:p-3 w-full flex flex-col min-h-0 overflow-hidden'
                : 'flex-1 px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 md:pb-12 max-w-6xl mx-auto w-full overflow-x-clip'
            }
          >
            {children}
          </main>
        </div>
      </div>
      {!fullWidth && <MobileNav />}
      <CreateRoomModal
        isOpen={isCreateRoomModalOpen}
        onClose={closeCreateRoomModal}
      />
    </div>
  );
};
