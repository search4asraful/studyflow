'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { RefreshCw, WifiOff } from 'lucide-react';
import { getSocket, measureSocketPing, reconnectSocket } from '../../lib/socket';
import { useRoomStore } from '../../stores/roomStore';
import { cn } from '../../lib/utils';

export const OnlineActivityStatus: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [socketConnected, setSocketConnected] = useState<boolean>(false);
  const [latency, setLatency] = useState<number | null>(null);
  const [isChecking, setIsChecking] = useState<boolean>(false);

  // Active room data from roomStore
  const room = useRoomStore((s) => s.room);
  const members = useRoomStore((s) => s.members);

  const onlineMemberCount = useMemo(() => {
    if (!room || !members) return 0;
    return members.filter((m) => m.isOnline).length;
  }, [room, members]);

  const pingServer = useCallback(async () => {
    if (typeof window === 'undefined') return;
    if (!navigator.onLine) {
      setLatency(null);
      return;
    }

    setIsChecking(true);
    try {
      const socket = getSocket();
      if (!socket.connected) {
        socket.connect();
      }
      const rtt = await measureSocketPing();
      setLatency(rtt);
      setSocketConnected(socket.connected);
    } catch {
      setLatency(null);
    } finally {
      setIsChecking(false);
    }
  }, []);

  const handleReconnect = useCallback(async () => {
    setIsChecking(true);
    reconnectSocket();
    await pingServer();
  }, [pingServer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Initial browser online state
    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      pingServer();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSocketConnected(false);
      setLatency(null);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // 2. Track Socket.IO connection status
    const socket = getSocket();
    setSocketConnected(socket.connected);

    const onSocketConnect = () => {
      setSocketConnected(true);
      pingServer();
    };

    const onSocketDisconnect = () => {
      setSocketConnected(false);
      setLatency(null);
    };

    socket.on('connect', onSocketConnect);
    socket.on('disconnect', onSocketDisconnect);

    const handleCustomConnected = () => {
      setSocketConnected(true);
      pingServer();
    };
    const handleCustomDisconnected = () => {
      setSocketConnected(false);
      setLatency(null);
    };

    window.addEventListener('studyflow:socket-connected', handleCustomConnected);
    window.addEventListener('studyflow:socket-disconnected', handleCustomDisconnected);
    window.addEventListener('studyflow:socket-reconnected', handleCustomConnected);

    // Initial ping measurement
    pingServer();

    // Periodic ping every 18 seconds to keep latency fresh & detect stale links
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        pingServer();
      }
    }, 18000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('studyflow:socket-connected', handleCustomConnected);
      window.removeEventListener('studyflow:socket-disconnected', handleCustomDisconnected);
      window.removeEventListener('studyflow:socket-reconnected', handleCustomConnected);
      socket.off('connect', onSocketConnect);
      socket.off('disconnect', onSocketDisconnect);
      clearInterval(interval);
    };
  }, [pingServer]);

  // Overall status classification (calm instrument colors, zero glow)
  const statusState = useMemo(() => {
    if (!isOnline) {
      return {
        label: 'Offline',
        tone: 'text-rose-600 dark:text-rose-400',
      };
    }
    if (!socketConnected) {
      return {
        label: 'Reconnecting',
        tone: 'text-accent',
      };
    }
    if (latency !== null && latency > 200) {
      return {
        label: 'High latency',
        tone: 'text-accent',
      };
    }
    return {
      label: 'Synced',
      tone: 'text-cool',
    };
  }, [isOnline, socketConnected, latency]);

  return (
    <div className="rounded-[6px] border border-border-subtle bg-surface px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {!isOnline && (
            <WifiOff className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
          )}
          <span className={cn('text-xs font-medium leading-[1.2] truncate', statusState.tone)}>
            {statusState.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {socketConnected && latency !== null && (
            <span className="font-measured text-xs text-foreground-secondary leading-none">
              {latency}ms
            </span>
          )}
          <button
            onClick={handleReconnect}
            disabled={isChecking}
            title={isChecking ? 'Checking latency…' : 'Refresh connection ping'}
            aria-label="Refresh connection ping"
            className="p-1 rounded-[4px] text-foreground-muted hover:text-foreground hover:bg-surface-elevated transition-colors duration-150 disabled:opacity-50 cursor-pointer"
            type="button"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn('w-3 h-3', isChecking && 'animate-spin text-accent')}
            />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle text-xs text-foreground-muted">
        <span className="truncate">
          {room ? (
            <>
              <span className="font-measured text-foreground-secondary">
                {onlineMemberCount}/{members.length}
              </span>{' '}
              {members.length === 1 ? 'peer' : 'peers'}
            </>
          ) : (
            'Workspace ready'
          )}
        </span>

        <Link
          href="/credits"
          className="text-xs text-foreground-muted hover:text-foreground transition-colors duration-150 shrink-0"
        >
          Specs
        </Link>
      </div>
    </div>
  );
};
