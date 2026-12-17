'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '../../../components/layout/AppShell';
import { useRoomStore } from '../../../stores/roomStore';
import { useAuthStore } from '../../../stores/authStore';
import { useTimerStore } from '../../../stores/timerStore';
import { useRoomSocket } from '../../../hooks/useRoomSocket';
import { PomodoroTimer } from '../../../components/timer/PomodoroTimer';
import { WorkspaceKanban } from '../../../components/tasks/WorkspaceKanban';
import { AstroRoomChatPanel } from '../../../components/rooms/AstroRoomChatPanel';
import { RoomInviteModal } from '../../../components/rooms/RoomInviteModal';
import { EditRoomModal } from '../../../components/rooms/EditRoomModal';
import { CreateTaskModal } from '../../../components/tasks/CreateTaskModal';
import { EditTaskModal } from '../../../components/tasks/EditTaskModal';
import { Button } from '../../../components/ui/Button';
import {
  ArrowLeft,
  Share2,
  MessageSquare,
  Users,
  Clock,
  CheckSquare,
  LogOut,
  Trash2,
  Loader2,
  Play,
  Pause,
  SkipForward,
  AlertCircle,
  Settings,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { cn, formatTimeRemaining } from '../../../lib/utils';
import { apiRequest, invalidateApiCache } from '../../../lib/api';
import { getSocket } from '../../../lib/socket';
import { playTaskCompletionSound } from '../../../lib/audio';
import { triggerConfetti } from '../../../lib/confetti';
import { Task, SOCKET_EVENTS } from '@studyflow/shared';

function RoomWorkspaceView({ roomId }: { roomId: string }) {
  const router = useRouter();

  // Zustand Stores
  const user = useAuthStore((s) => s.user);
  const storeRoom = useRoomStore((s) => s.room);
  const storeRole = useRoomStore((s) => s.role);
  const storeMembers = useRoomStore((s) => s.members);
  const storeTasks = useRoomStore((s) => s.tasks);
  const storeActivities = useRoomStore((s) => s.activities);
  const isStoreLoading = useRoomStore((s) => s.isLoading);
  const storeError = useRoomStore((s) => s.error);

  // Timer Store for sticky mini-bar
  const timerDisplaySeconds = useTimerStore((s) => s.displaySeconds);
  const timerPhase = useTimerStore((s) => s.phase);
  const timerStatus = useTimerStore((s) => s.status);
  const timerCycle = useTimerStore((s) => s.currentCycle);

  const isCurrentRoomLoaded = !isStoreLoading && storeRoom !== null && storeRoom.id === roomId;

  // Authoritative room and role (no mock data fallback)
  const room = storeRoom;
  const role = storeRole || 'MEMBER';

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isEditRoomModalOpen, setIsEditRoomModalOpen] = useState(false);
  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  // Active focus target task
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // View mode in the main stage: 'focus' (Timer Hero + List) | 'board' (Timer Hero + Kanban)
  const [stageMode, setStageMode] = useState<'focus' | 'board'>('focus');

  // Desktop side panel toggle (Chat & Members)
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);
  const [sidePanelTab, setSidePanelTab] = useState<'chat' | 'members'>('chat');

  // Mobile active tab: 'timer' | 'tasks' | 'chat'
  const [mobileTab, setMobileTab] = useState<'timer' | 'tasks' | 'chat'>('timer');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const processedActivityIdsRef = useRef<Set<string>>(new Set());
  const isInitialMountRef = useRef(true);

  const isOwner = Boolean(
    (room?.ownerId && user?.id && room.ownerId === user.id) || role === 'OWNER'
  );
  const canControlTimer = role === 'OWNER' || role === 'MODERATOR';

  // Track unread chat messages for badge
  useEffect(() => {
    if (!storeActivities || storeActivities.length === 0) return;

    if (isInitialMountRef.current) {
      storeActivities.forEach((act) => processedActivityIdsRef.current.add(act.id));
      isInitialMountRef.current = false;
      return;
    }

    if (mobileTab === 'chat' || isSidePanelOpen) {
      setUnreadChatCount(0);
      storeActivities.forEach((act) => processedActivityIdsRef.current.add(act.id));
      return;
    }

    let newUnread = 0;
    for (const act of storeActivities) {
      if (!processedActivityIdsRef.current.has(act.id)) {
        processedActivityIdsRef.current.add(act.id);
        const isFromMe = act.userId === user?.id;
        if (!isFromMe && (act.action === 'CHAT_MESSAGE' || act.action === 'DIRECT_CHAT')) {
          newUnread += 1;
        }
      }
    }

    if (newUnread > 0) {
      setUnreadChatCount((prev) => prev + newUnread);
    }
  }, [storeActivities, mobileTab, isSidePanelOpen, user?.id]);

  // Socket actions
  const {
    startTimer,
    pauseTimer,
    resumeTimer,
    skipPhase,
    createTask,
    updateTask,
    deleteTask,
    claimTask,
    sendChatMessage,
    updateMemberRole,
    leaveRoom,
  } = useRoomSocket(roomId);

  const handleToggleSideTab = (tab: 'chat' | 'members') => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    if (isMobile) {
      if (mobileTab === 'chat' && sidePanelTab === tab) {
        setMobileTab('timer');
      } else {
        setSidePanelTab(tab);
        setMobileTab('chat');
      }
    } else {
      if (isSidePanelOpen && sidePanelTab === tab) {
        setIsSidePanelOpen(false);
      } else {
        setSidePanelTab(tab);
        setIsSidePanelOpen(true);
      }
    }
    if (tab === 'chat') {
      setUnreadChatCount(0);
    }
  };

  const handleLeaveOrDeleteRoom = async () => {
    if (isLeaving) return;

    if (isOwner) {
      const confirmDelete = window.confirm(
        'Are you sure you want to delete this study room? This will permanently end the session for all participants.'
      );
      if (!confirmDelete) return;

      try {
        setIsLeaving(true);
        const socket = getSocket();
        if (socket.connected) {
          socket.emit(SOCKET_EVENTS.CLIENT.ROOM_LEAVE, { roomId });
        }
        await apiRequest(`/rooms/${roomId}`, { method: 'DELETE' });
        toast.success('Study room deleted');
        invalidateApiCache('/rooms');
        useRoomStore.getState().clearRoom();
        router.replace('/rooms');
      } catch (err: any) {
        toast.error(err.message || 'Failed to delete room');
        setIsLeaving(false);
      }
    } else {
      const confirmLeave = window.confirm('Are you sure you want to leave this study room?');
      if (!confirmLeave) return;

      try {
        setIsLeaving(true);
        await leaveRoom();
        toast.success('You left the study room');
        invalidateApiCache('/rooms');
        useRoomStore.getState().clearRoom();
        router.replace('/rooms');
      } catch (err: any) {
        toast.error(err.message || 'Failed to leave room');
        setIsLeaving(false);
      }
    }
  };

  // Active focus task
  const activeFocusTask = useMemo(() => {
    if (!activeTaskId) return null;
    return storeTasks.find((t) => t.id === activeTaskId) || null;
  }, [activeTaskId, storeTasks]);

  const handleSelectFocusTask = (task: Task) => {
    if (activeTaskId === task.id) {
      setActiveTaskId(null);
      toast.info('Focus target cleared');
    } else {
      setActiveTaskId(task.id);
      toast.success(`Focus target: ${task.title}`);
    }
  };

  const handleCompleteActiveFocusTask = () => {
    if (!activeTaskId) return;
    updateTask(activeTaskId, { status: 'COMPLETED' });
    playTaskCompletionSound();
    triggerConfetti({ particleCount: 70 });
    toast.success('Focus target completed! Great work!');
    setActiveTaskId(null);
  };

  if (storeError) {
    return (
      <div className="flex flex-col items-center justify-center flex-1 min-h-[450px] p-6 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shadow-xs">
          <AlertCircle className="w-7 h-7" />
        </div>
        <div className="space-y-1.5 max-w-md">
          <h2 className="text-base font-bold text-foreground">Room Unavailable</h2>
          <p className="text-xs text-foreground-muted leading-relaxed">
            {storeError || 'This study room could not be found or you do not have permission to access it.'}
          </p>
        </div>
        <Link href="/rooms">
          <Button variant="primary" size="sm" className="gap-2 cursor-pointer font-semibold">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Rooms</span>
          </Button>
        </Link>
      </div>
    );
  }

  if (!isCurrentRoomLoaded || !room) {
    return (
      <div className="flex flex-col items-center justify-center flex-1 min-h-[450px] p-6 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center shadow-xs">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-foreground">Entering Study Room...</h2>
          <p className="text-xs text-foreground-muted">
            Synchronizing focus timer & collaborative workspace
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col h-full min-h-0 overflow-hidden">
        {/* Single Minimal Hairline Header */}
        <header className="h-12 px-3 sm:px-5 flex items-center justify-between border-b border-border/60 bg-canvas/90 backdrop-blur-md shrink-0 select-none">
          {/* Left: Back Link & Room Identity */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <Link
              href="/rooms"
              className="text-foreground-muted hover:text-foreground transition-colors p-1 -ml-1 rounded-lg"
              title="Back to all rooms"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="flex items-center gap-2 min-w-0 flex-1">
              <h1 className="text-xs sm:text-sm font-semibold text-foreground tracking-tight truncate">
                {room.name}
              </h1>

              <span className="hidden sm:inline-flex text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-surface-subtle text-foreground-secondary border border-border/80 shrink-0">
                {role}
              </span>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Invite Button */}
            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] text-accent font-medium hover:bg-accent/10 border border-accent/30 rounded-lg cursor-pointer transition-colors"
              type="button"
              title="Invite Members"
            >
              <Share2 className="w-3 h-3 text-accent" />
              <span className="hidden xs:inline">Invite</span>
            </button>

            {/* Edit Room Button (Host only) */}
            {isOwner && (
              <button
                onClick={() => setIsEditRoomModalOpen(true)}
                className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-foreground-secondary hover:text-foreground bg-surface-subtle hover:bg-surface-elevated border border-border/80 hover:border-accent/40 rounded-lg cursor-pointer transition-colors"
                type="button"
                title="Edit Study Room"
              >
                <Settings className="w-3 h-3" />
                <span className="hidden sm:inline">Edit</span>
              </button>
            )}

            {/* Chat Toggle */}
            <button
              type="button"
              onClick={() => handleToggleSideTab('chat')}
              className={cn(
                'inline-flex items-center gap-1 sm:gap-1.5 h-7 px-2 sm:px-2.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer',
                ((isSidePanelOpen && sidePanelTab === 'chat') || (mobileTab === 'chat' && sidePanelTab === 'chat'))
                  ? 'bg-accent text-white border-accent shadow-xs'
                  : 'bg-surface-subtle text-foreground-secondary hover:text-foreground border-border/80'
              )}
              title="Toggle Room Chat"
            >
              <MessageSquare className="w-3 h-3" />
              <span className="hidden sm:inline">Chat</span>
              {unreadChatCount > 0 && !((isSidePanelOpen || mobileTab === 'chat') && sidePanelTab === 'chat') && (
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-rose-500 text-white animate-pulse">
                  +{unreadChatCount}
                </span>
              )}
            </button>

            {/* Members Toggle */}
            <button
              type="button"
              onClick={() => handleToggleSideTab('members')}
              className={cn(
                'inline-flex items-center gap-1 sm:gap-1.5 h-7 px-2 sm:px-2.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer',
                ((isSidePanelOpen && sidePanelTab === 'members') || (mobileTab === 'chat' && sidePanelTab === 'members'))
                  ? 'bg-accent text-white border-accent shadow-xs'
                  : 'bg-surface-subtle text-foreground-secondary hover:text-foreground border-border/80'
              )}
              title="Toggle Room Members"
            >
              <Users className="w-3 h-3" />
              <span className="hidden sm:inline">Members</span>
              <span
                className={cn(
                  'text-[9px] font-mono font-semibold px-1.5 py-0.2 rounded-full',
                  ((isSidePanelOpen && sidePanelTab === 'members') || (mobileTab === 'chat' && sidePanelTab === 'members'))
                    ? 'bg-white/20 text-white'
                    : 'bg-surface-elevated text-foreground-muted border border-border/60'
                )}
              >
                {storeMembers.length}
              </span>
            </button>

            {/* Leave / Delete Action */}
            <button
              onClick={handleLeaveOrDeleteRoom}
              disabled={isLeaving}
              className="h-7 px-2 inline-flex items-center justify-center text-foreground-muted hover:text-rose-400 hover:bg-rose-500/10 rounded-lg cursor-pointer transition-colors"
              type="button"
              title={isOwner ? 'Delete Study Room' : 'Leave Study Room'}
            >
              {isLeaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isOwner ? (
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <LogOut className="w-3.5 h-3.5 text-rose-400" />
              )}
            </button>
          </div>
        </header>

        {/* Mobile View Selector Bar (< lg) */}
        <div className="flex lg:hidden px-3 py-2 border-b border-border/50 bg-canvas/90 backdrop-blur-md shrink-0 select-none">
          <div className="grid grid-cols-2 gap-1 w-full p-1 rounded-xl bg-surface-subtle/80 border border-border/70">
            <button
              type="button"
              onClick={() => setMobileTab('timer')}
              className={cn(
                'py-1.5 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                mobileTab === 'timer'
                  ? 'bg-surface-elevated text-foreground font-semibold shadow-2xs border border-border/70'
                  : 'text-foreground-muted hover:text-foreground border border-transparent'
              )}
            >
              <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>Focus</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab('tasks')}
              className={cn(
                'py-1.5 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                mobileTab === 'tasks'
                  ? 'bg-surface-elevated text-foreground font-semibold shadow-2xs border border-border/70'
                  : 'text-foreground-muted hover:text-foreground border border-transparent'
              )}
            >
              <CheckSquare className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>Tasks</span>
              <span className="text-[10px] font-mono text-foreground-muted">
                ({storeTasks.length})
              </span>
            </button>
          </div>
        </div>

        {/* Compact Single-Row Sticky Mobile Mini-Timer Bar (Shown only when in mobile 'tasks' or 'chat' tab) */}
        {mobileTab !== 'timer' && (
          <div className="flex lg:hidden items-center justify-between gap-2 px-3 py-2 bg-surface-elevated/95 border-b border-border/80 shadow-xs shrink-0 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setMobileTab('timer')}
              className="flex items-center gap-2 cursor-pointer text-left min-w-0"
              title="Return to full Timer"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="text-[10px] font-bold text-accent font-mono uppercase px-1.5 py-0.5 rounded bg-accent/10 border border-accent/20 shrink-0">
                {timerPhase.replace('_', ' ')}
              </span>
              <span className="text-lg font-extrabold font-mono tabular-nums text-foreground">
                {formatTimeRemaining(timerDisplaySeconds)}
              </span>
              <span className="text-[10px] font-mono text-foreground-muted hidden sm:inline">
                • Interval {timerCycle}
              </span>
            </button>

            {canControlTimer && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (timerStatus === 'RUNNING') pauseTimer();
                    else if (timerStatus === 'PAUSED') resumeTimer();
                    else startTimer();
                  }}
                  className="h-7 px-2.5 rounded-lg bg-accent text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  {timerStatus === 'RUNNING' ? (
                    <Pause className="w-3 h-3 fill-current" />
                  ) : (
                    <Play className="w-3 h-3 fill-current" />
                  )}
                  <span>{timerStatus === 'RUNNING' ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => skipPhase()}
                  className="h-7 w-7 rounded-lg bg-surface-subtle text-foreground-secondary hover:text-foreground border border-border flex items-center justify-center cursor-pointer"
                  title="Skip phase"
                >
                  <SkipForward className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Main Work Area: Center Stage + Optional Side Panel */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Center Stage: The Heart of the Study Room */}
          <div
            className={cn(
              'flex-1 min-w-0 flex flex-col min-h-0 overflow-y-auto px-3 py-3 sm:px-6 sm:py-4',
              mobileTab === 'chat' && 'hidden lg:flex'
            )}
          >
            {/* Mobile Tab: 'tasks' view */}
            {mobileTab === 'tasks' ? (
              <div className="flex-1 flex flex-col min-h-0 pb-4">
                <WorkspaceKanban
                  tasks={storeTasks}
                  isLoading={!isCurrentRoomLoaded}
                  onUpdateTask={(taskId, updates) => updateTask(taskId, updates)}
                  onDeleteTask={(taskId) => {
                    if (activeTaskId === taskId) setActiveTaskId(null);
                    deleteTask(taskId);
                  }}
                  onClaimTask={(taskId) => claimTask(taskId)}
                  currentUserId={user?.id}
                  currentUserRole={role}
                  roomOwnerId={room.ownerId}
                  onOpenCreateModal={() => setIsCreateTaskModalOpen(true)}
                  members={storeMembers}
                  activeTaskId={activeTaskId}
                  onSelectFocusTask={handleSelectFocusTask}
                />
              </div>
            ) : (
              /* Desktop Focus/Board View & Mobile 'timer' tab */
              <div className="flex-1 flex flex-col max-w-7xl w-full mx-auto pb-6">
                {/* HERO POMODORO TIMER CENTERPIECE */}
                <PomodoroTimer
                  onStart={startTimer}
                  onPause={pauseTimer}
                  onResume={resumeTimer}
                  onSkip={skipPhase}
                  activeTaskTitle={activeFocusTask?.title}
                  onCompleteActiveTask={handleCompleteActiveFocusTask}
                  onClearActiveTask={() => setActiveTaskId(null)}
                />

                {/* SPRINT TASKS (Unified List & Kanban Workspace) */}
                <div className="mt-6 sm:mt-8 pt-4 border-t border-border/50 flex-1 flex flex-col min-h-0">
                  <div className="flex items-center gap-2 mb-3 shrink-0">
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Session Tasks
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-subtle text-foreground-secondary border border-border/70">
                      {storeTasks.filter((t) => t.status !== 'COMPLETED').length} active
                    </span>
                  </div>

                  <div className={cn('flex flex-col', stageMode === 'board' ? 'min-h-[480px]' : 'flex-1 min-h-[320px]')}>
                    <WorkspaceKanban
                      tasks={storeTasks}
                      isLoading={!isCurrentRoomLoaded}
                      onUpdateTask={(taskId, updates) => updateTask(taskId, updates)}
                      onDeleteTask={(taskId) => {
                        if (activeTaskId === taskId) setActiveTaskId(null);
                        deleteTask(taskId);
                      }}
                      onClaimTask={(taskId) => claimTask(taskId)}
                      currentUserId={user?.id}
                      currentUserRole={role}
                      roomOwnerId={room.ownerId}
                      onOpenCreateModal={() => setIsCreateTaskModalOpen(true)}
                      members={storeMembers}
                      activeTaskId={activeTaskId}
                      onSelectFocusTask={handleSelectFocusTask}
                      viewMode={stageMode === 'board' ? 'board' : 'list'}
                      onViewModeChange={(mode) => setStageMode(mode === 'board' ? 'board' : 'focus')}
                      className={cn('flex-1', stageMode === 'board' ? 'min-h-[480px]' : 'min-h-[320px]')}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Desktop Slide-Over Side Panel: Room Chat & Members */}
          <aside
            aria-hidden={!isSidePanelOpen}
            className={cn(
              'hidden lg:flex flex-col h-full min-h-0 shrink-0 overflow-hidden bg-surface/90 backdrop-blur-xl transition-[width,opacity,transform,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              isSidePanelOpen
                ? 'w-80 xl:w-88 opacity-100 translate-x-0 border-l border-border/60'
                : 'w-0 opacity-0 translate-x-6 border-l border-transparent pointer-events-none'
            )}
          >
            <div className="w-80 xl:w-88 h-full min-h-0 shrink-0">
              <AstroRoomChatPanel
                onSendMessage={(msg, recipientId) => sendChatMessage(msg, recipientId)}
                onUpdateMemberRole={(targetUserId, newRole) => updateMemberRole(targetUserId, newRole)}
                incomingActivities={storeActivities}
                members={storeMembers}
                currentUserRole={role}
                roomOwnerId={room.ownerId}
                activeTab={sidePanelTab}
                onTabChange={setSidePanelTab}
                className="h-full min-h-0"
              />
            </div>
          </aside>

          {/* Mobile Full-Screen Chat View (when mobileTab === 'chat') */}
          {mobileTab === 'chat' && (
            <div className="flex-1 flex flex-col h-full min-h-0 lg:hidden p-2 sm:p-3">
              <AstroRoomChatPanel
                onSendMessage={(msg, recipientId) => sendChatMessage(msg, recipientId)}
                onUpdateMemberRole={(targetUserId, newRole) => updateMemberRole(targetUserId, newRole)}
                incomingActivities={storeActivities}
                members={storeMembers}
                currentUserRole={role}
                roomOwnerId={room.ownerId}
                activeTab={sidePanelTab}
                onTabChange={setSidePanelTab}
                className="h-full min-h-0 rounded-2xl border border-border/60"
              />
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <RoomInviteModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        roomName={room.name}
        inviteCode={room.inviteCode || roomId}
      />

      <EditRoomModal
        isOpen={isEditRoomModalOpen}
        onClose={() => setIsEditRoomModalOpen(false)}
        room={room}
        onSuccess={(updated) => {
          useRoomStore.getState().updateRoom(updated);
        }}
      />

      <CreateTaskModal
        isOpen={isCreateTaskModalOpen}
        onClose={() => setIsCreateTaskModalOpen(false)}
        onSubmit={(taskData) => createTask(taskData)}
        members={storeMembers}
        canAssignMultiple={canControlTimer}
      />

      {editingTask && (
        <EditTaskModal
          isOpen={Boolean(editingTask)}
          onClose={() => setEditingTask(null)}
          onSubmit={(taskId, updates) => {
            updateTask(taskId, updates);
            setEditingTask(null);
          }}
          task={editingTask}
          members={storeMembers}
          canAssignMultiple={canControlTimer}
        />
      )}
    </>
  );
}

export default function StudyRoomWorkspacePage() {
  const params = useParams();
  const roomId = (params?.id as string) || 'SD3ASTRO';

  return (
    <AppShell fullWidth={true}>
      <RoomWorkspaceView roomId={roomId} />
    </AppShell>
  );
}
