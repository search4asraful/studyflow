import { create } from 'zustand';
import { AuthoritativeTimerState, TimerPhase, TimerStatus } from '@studyflow/shared';
import { playTimerCountdownTick, playCompletionChime } from '../lib/audio';

interface TimerStoreState {
  authoritativeState: AuthoritativeTimerState | null;
  displaySeconds: number;
  phase: TimerPhase;
  status: TimerStatus;
  currentCycle: number;
  totalPhaseDuration: number;
  percentRemaining: number;
  serverClockOffset: number; // serverTime - clientTime (ms)

  syncAuthoritativeState: (state: AuthoritativeTimerState) => void;
  syncTick: (remainingSeconds: number, serverTimestamp: number) => void;
  localTick: () => void;
  resetTimer: () => void;
}

export const useTimerStore = create<TimerStoreState>((set, get) => ({
  authoritativeState: null,
  displaySeconds: 25 * 60,
  phase: 'FOCUS',
  status: 'IDLE',
  currentCycle: 1,
  totalPhaseDuration: 25 * 60,
  percentRemaining: 100,
  serverClockOffset: 0,

  syncAuthoritativeState: (state) => {
    const prevState = get().authoritativeState;
    if (
      prevState &&
      (prevState.phase !== state.phase ||
        (state.status === 'COMPLETED' && prevState.status !== 'COMPLETED'))
    ) {
      playCompletionChime();
    }

    const offset =
      typeof state.serverTimestamp === 'number'
        ? state.serverTimestamp - Date.now()
        : get().serverClockOffset;

    const duration = state.totalPhaseDuration || 1500;
    const accurateRemaining = Math.max(0, Math.min(duration, state.remainingSeconds));
    const percent = Math.min(100, Math.max(0, (accurateRemaining / duration) * 100));

    set({
      authoritativeState: state,
      displaySeconds: accurateRemaining,
      phase: state.phase,
      status: state.status,
      currentCycle: state.currentCycle,
      totalPhaseDuration: duration,
      percentRemaining: percent,
      serverClockOffset: offset,
    });
  },

  syncTick: (serverRemaining, serverTimestamp) => {
    const state = get();
    const duration = state.totalPhaseDuration || 1500;
    const nextOffset =
      typeof serverTimestamp === 'number'
        ? serverTimestamp - Date.now()
        : state.serverClockOffset;

    // Never jump backwards by 1s from phase offset between client and server intervals.
    // Reconcile immediately if client is ahead of server or drifted by more than 1s.
    const drift = Math.abs(state.displaySeconds - serverRemaining);
    const shouldUpdate = serverRemaining < state.displaySeconds || drift > 1;

    if (shouldUpdate) {
      const clamped = Math.max(0, Math.min(duration, serverRemaining));
      const percent = Math.min(100, Math.max(0, (clamped / duration) * 100));
      set({
        displaySeconds: clamped,
        percentRemaining: percent,
        serverClockOffset: nextOffset,
      });
    } else if (nextOffset !== state.serverClockOffset) {
      set({ serverClockOffset: nextOffset });
    }
  },

  localTick: () => {
    const state = get();
    if (state.status !== 'RUNNING') return;

    const duration = state.totalPhaseDuration || 1500;
    const auth = state.authoritativeState;

    // When we have an authoritative running anchor, compute elapsed time directly
    // so client & server always agree and never bounce back and forth by 1s.
    let nextSeconds: number;
    if (auth && auth.status === 'RUNNING' && auth.startedAt) {
      const serverNow = Date.now() + state.serverClockOffset;
      const elapsed = Math.floor((serverNow - new Date(auth.startedAt).getTime()) / 1000);
      const anchorRemaining =
        auth.remainingSeconds +
        (typeof auth.serverTimestamp === 'number'
          ? Math.max(0, Math.floor((auth.serverTimestamp - new Date(auth.startedAt).getTime()) / 1000))
          : 0);
      nextSeconds = Math.max(0, Math.min(duration, anchorRemaining - Math.max(0, elapsed)));
    } else if (state.displaySeconds > 0) {
      nextSeconds = state.displaySeconds - 1;
    } else {
      return;
    }

    if (nextSeconds === state.displaySeconds) return;

    // Never tick backwards while running
    if (nextSeconds > state.displaySeconds) return;

    const percent = Math.min(100, Math.max(0, (nextSeconds / duration) * 100));
    set({
      displaySeconds: nextSeconds,
      percentRemaining: percent,
    });

    // Warning countdown audio 1-3 seconds before cycle ends
    if (nextSeconds > 0 && nextSeconds <= 3 && duration > 5) {
      playTimerCountdownTick(nextSeconds);
    } else if (nextSeconds === 0) {
      playCompletionChime();
    }
  },

  resetTimer: () =>
    set({
      authoritativeState: null,
      displaySeconds: 25 * 60,
      phase: 'FOCUS',
      status: 'IDLE',
      currentCycle: 1,
      totalPhaseDuration: 25 * 60,
      percentRemaining: 100,
      serverClockOffset: 0,
    }),
}));
