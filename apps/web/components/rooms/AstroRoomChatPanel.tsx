'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Send,
  MessageSquare,
  Users,
  ArrowLeft,
  Lock,
  Sparkles,
  AtSign,
  X,
  Crown,
  Shield,
  ChevronDown,
  UserCheck,
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { RoomMember, RoomRole } from '@studyflow/shared';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { cn } from '../../lib/utils';
import { format } from 'date-fns';
import { playChatSound } from '../../lib/audio';

export interface WorkspaceMember {
  id: string;
  name: string;
  email: string;
  role: string;
  title: string;
  avatarUrl: string;
  isOnline: boolean;
}

export const WORKSPACE_MEMBERS: WorkspaceMember[] = [
  {
    id: 'sarah-chen',
    name: 'Dr. Sarah Chen',
    email: 'sarah.chen@astro.io',
    role: 'MEMBER',
    title: 'Lead Propulsion Engineer',
    avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&auto=format&fit=crop&q=80',
    isOnline: true,
  },
  {
    id: 'marcus-vance',
    name: 'Marcus Vance',
    email: 'marcus.v@astro.io',
    role: 'MEMBER',
    title: 'Avionics Architect',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
    isOnline: true,
  },
  {
    id: 'elena-rostova',
    name: 'Elena Rostova',
    email: 'elena.r@astro.io',
    role: 'MEMBER',
    title: 'Orbital Mechanics Specialist',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    isOnline: true,
  },
];

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  content: string;
  timestamp: string;
  isSystem?: boolean;
  type?: 'chat' | 'activity';
}

interface AstroRoomChatPanelProps {
  onSendMessage?: (message: string, recipientId?: string) => void;
  onUpdateMemberRole?: (targetUserId: string, newRole: RoomRole) => void;
  className?: string;
  incomingActivities?: Array<{
    id: string;
    action: string;
    userName: string;
    details?: string;
    createdAt: string;
    userId?: string;
    recipientId?: string;
  }>;
  members?: RoomMember[];
  currentUserRole?: RoomRole;
  roomOwnerId?: string;
  activeTab?: 'chat' | 'members';
  onTabChange?: (tab: 'chat' | 'members') => void;
}

const QUICK_REACTIONS = ['🔥', '👏', '🧠', '☕', '🎯', '💯'];

export const AstroRoomChatPanel: React.FC<AstroRoomChatPanelProps> = ({
  onSendMessage,
  onUpdateMemberRole,
  className = '',
  incomingActivities,
  members,
  currentUserRole,
  roomOwnerId,
  activeTab: controlledTab,
  onTabChange,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mentionPopoverRef = useRef<HTMLDivElement>(null);
  const contentAreaRef = useRef<HTMLDivElement>(null);

  // Track open role dropdown on member card
  const [roleMenuOpenMemberId, setRoleMenuOpenMemberId] = useState<string | null>(null);
  // Track expanded consecutive activity groups in the chat feed
  const [expandedActivityGroups, setExpandedActivityGroups] = useState<Set<string>>(new Set());

  const authUser = useAuthStore((s) => s.user);

  // Dynamically determine current user's effective role in this room
  const effectiveRole: RoomRole = useMemo(() => {
    if (currentUserRole) return currentUserRole;
    if (roomOwnerId && authUser?.id && authUser.id === roomOwnerId) return 'OWNER';
    const foundMember = members?.find((m) => m.userId === authUser?.id);
    if (foundMember) return foundMember.role;
    return 'MEMBER';
  }, [currentUserRole, roomOwnerId, authUser?.id, members]);

  const canManageRoles = effectiveRole === 'OWNER';

  const currentUser: WorkspaceMember = useMemo(
    () => ({
      id: authUser?.id || 'current-user',
      name: authUser?.name || 'You',
      email: authUser?.email || '',
      role: effectiveRole,
      title:
        effectiveRole === 'OWNER'
          ? 'Room Host'
          : effectiveRole === 'MODERATOR'
          ? 'Moderator'
          : 'Study Mate',
      avatarUrl: authUser?.avatarUrl || '',
      isOnline: true,
    }),
    [authUser, effectiveRole]
  );

  const activeMembers: WorkspaceMember[] = useMemo(() => {
    if (members && members.length > 0) {
      return members
        .filter((m) => m.userId !== currentUser.id)
        .map((m) => {
          const isOwner = roomOwnerId ? m.userId === roomOwnerId : m.role === 'OWNER';
          const role = isOwner ? 'OWNER' : m.role;
          return {
            id: m.userId,
            name: m.user.name,
            email: m.user.email,
            role,
            title: isOwner ? 'Room Host' : role === 'MODERATOR' ? 'Moderator' : 'Study Mate',
            avatarUrl: m.user.avatarUrl || '',
            isOnline: Boolean(m.isOnline),
          };
        });
    }
    return [];
  }, [members, currentUser.id, roomOwnerId]);

  // Dynamic online count
  const onlineCount = useMemo(() => {
    const othersOnline = activeMembers.filter((m) => m.isOnline).length;
    return othersOnline + 1; // including current user
  }, [activeMembers]);

  // Active top tab: 'chat' | 'members'
  const [internalTab, setInternalTab] = useState<'chat' | 'members'>('chat');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: 'chat' | 'members') => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalTab(tab);
    }
  };

  // 1-on-1 Private Chat state: null means group room chat, or a specific member
  const [privateChatMember, setPrivateChatMember] = useState<WorkspaceMember | null>(null);

  // Group room chat messages
  const [roomMessages, setRoomMessages] = useState<ChatMessageItem[]>([]);

  // Private 1-on-1 threads isolated per member ID
  const [privateThreads, setPrivateThreads] = useState<Record<string, ChatMessageItem[]>>({});

  // Chat input string
  const [inputText, setInputText] = useState('');

  // Mention autocomplete state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  // Incoming message indicators
  const [unreadDirect, setUnreadDirect] = useState<Record<string, number>>({});
  const [incomingDirectAlert, setIncomingDirectAlert] = useState<{
    senderId: string;
    senderName: string;
    content: string;
  } | null>(null);

  const isInitialMountRef = useRef(true);
  const processedActivityIdsRef = useRef<Set<string>>(new Set());

  // Sync incoming socket activities and chat messages into room feed without duplicates
  useEffect(() => {
    if (!incomingActivities || incomingActivities.length === 0) return;

    const isInitial = isInitialMountRef.current;
    if (isInitial) {
      incomingActivities.forEach((act) => processedActivityIdsRef.current.add(act.id));
      isInitialMountRef.current = false;
    }

    setRoomMessages((prev) => {
      let updated = [...prev];
      let hasChanges = false;

      for (const act of incomingActivities) {
        const isNewActivity = !processedActivityIdsRef.current.has(act.id);
        processedActivityIdsRef.current.add(act.id);

        if (updated.some((m) => m.id === act.id)) {
          continue;
        }

        if (act.action === 'DIRECT_CHAT') {
          const isFromMe = act.userId === currentUser.id;
          const otherUserId = isFromMe ? act.recipientId : act.userId;
          if (otherUserId) {
            const messageText = act.details || '';
            const actTime = new Date(act.createdAt).getTime();

            // Audio chime & indicator for new incoming direct message from someone else
            if (isNewActivity && !isFromMe) {
              playChatSound();

              if (!privateChatMember || privateChatMember.id !== act.userId) {
                setUnreadDirect((prevUnread) => ({
                  ...prevUnread,
                  [otherUserId]: (prevUnread[otherUserId] || 0) + 1,
                }));

                setIncomingDirectAlert({
                  senderId: otherUserId,
                  senderName: act.userName,
                  content: messageText,
                });
              }
            }

            setPrivateThreads((prevThreads) => {
              const list = [...(prevThreads[otherUserId] || [])];
              if (list.some((m) => m.id === act.id)) return prevThreads;

              // Reconcile optimistic message
              const optimisticIndex = list.findIndex(
                (m) =>
                  m.content.trim() === messageText.trim() &&
                  (m.senderId === currentUser.id || m.senderName === act.userName) &&
                  Math.abs(new Date(m.timestamp).getTime() - actTime) < 15000
              );

              if (optimisticIndex !== -1) {
                list[optimisticIndex] = {
                  ...list[optimisticIndex],
                  id: act.id,
                  timestamp: act.createdAt,
                };
                return {
                  ...prevThreads,
                  [otherUserId]: list,
                };
              }

              return {
                ...prevThreads,
                [otherUserId]: [
                  ...list,
                  {
                    id: act.id,
                    senderId: act.userId || 'participant',
                    senderName: act.userName,
                    content: messageText,
                    timestamp: act.createdAt,
                    type: 'chat',
                  },
                ],
              };
            });
          }
          continue;
        }

        if (act.action === 'CHAT_MESSAGE') {
          const messageText = act.details || '';
          const actTime = new Date(act.createdAt).getTime();
          const isFromMe = act.userId === currentUser.id;

          // Audio chime & indicator for new room messages from others
          if (isNewActivity && !isFromMe) {
            playChatSound();
          }

          const optimisticIndex = updated.findIndex(
            (m) =>
              m.type === 'chat' &&
              m.content.trim() === messageText.trim() &&
              (m.senderName === act.userName || m.senderId === currentUser.id) &&
              Math.abs(new Date(m.timestamp).getTime() - actTime) < 15000
          );

          if (optimisticIndex !== -1) {
            updated[optimisticIndex] = {
              ...updated[optimisticIndex],
              id: act.id,
              timestamp: act.createdAt,
            };
            hasChanges = true;
          } else {
            updated.push({
              id: act.id,
              senderId: act.userId || 'participant',
              senderName: act.userName,
              content: messageText,
              timestamp: act.createdAt,
              type: 'chat',
            });
            hasChanges = true;
          }
        } else {
          const shortName = act.userName.trim().split(/\s+/).slice(0, 2).join(' ');
          let cleanText = '';
          if (act.details) {
            cleanText = act.details.startsWith(act.userName)
              ? `${shortName}${act.details.slice(act.userName.length)}`
              : `${shortName}: ${act.details}`;
          } else {
            cleanText = `${shortName} ${act.action.replace(/_/g, ' ').toLowerCase()}`;
          }

          // Deduplicate identical system/task activity within 5s
          const actTime = new Date(act.createdAt).getTime();
          const isDuplicate = updated.some(
            (m) =>
              m.isSystem &&
              m.content.trim() === cleanText.trim() &&
              Math.abs(new Date(m.timestamp).getTime() - actTime) < 5000
          );
          if (isDuplicate) continue;

          updated.push({
            id: act.id,
            senderId: 'system',
            senderName: act.userName,
            content: cleanText,
            timestamp: act.createdAt,
            isSystem: true,
            type: 'activity',
          });
          hasChanges = true;
        }
      }

      return hasChanges ? updated : prev;
    });
  }, [incomingActivities, currentUser.id, privateChatMember, activeTab]);

  // Auto-scroll to bottom whenever messages update
  useEffect(() => {
    if (feedScrollRef.current) {
      feedScrollRef.current.scrollTo({
        top: feedScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [roomMessages, privateThreads, privateChatMember, activeTab]);

  const handleOpenPrivateChat = (member: WorkspaceMember) => {
    setActiveTab('chat');
    setPrivateChatMember(member);

    // Clear unread for this member
    setUnreadDirect((prev) => {
      if (!prev[member.id]) return prev;
      const updated = { ...prev };
      delete updated[member.id];
      return updated;
    });

    if (incomingDirectAlert?.senderId === member.id) {
      setIncomingDirectAlert(null);
    }

    if (contentAreaRef.current) {
      gsap.fromTo(
        contentAreaRef.current,
        { opacity: 0, x: 10 },
        { opacity: 1, x: 0, duration: 0.2, ease: 'power2.out' }
      );
    }
  };

  const handleBackToRoomChat = () => {
    setPrivateChatMember(null);

    if (contentAreaRef.current) {
      gsap.fromTo(
        contentAreaRef.current,
        { opacity: 0, x: -10 },
        { opacity: 1, x: 0, duration: 0.2, ease: 'power2.out' }
      );
    }
  };

  // Mention Autocomplete detection
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputText(val);

    const cursorPos = e.target.selectionStart || 0;
    const textBeforeCursor = val.slice(0, cursorPos);
    const lastAtIdx = textBeforeCursor.lastIndexOf('@');

    if (lastAtIdx !== -1) {
      const charBeforeAt = lastAtIdx > 0 ? textBeforeCursor[lastAtIdx - 1] : ' ';
      if (charBeforeAt === ' ' || charBeforeAt === '\n') {
        const query = textBeforeCursor.slice(lastAtIdx + 1);
        if (!query.includes(' ') && query.length <= 25) {
          setMentionQuery(query.toLowerCase());
          setMentionIndex(0);
          return;
        }
      }
    }
    setMentionQuery(null);
  };

  const allWorkspaceMembers = useMemo(
    () => (activeMembers.length > 0 ? [...activeMembers, currentUser] : [currentUser]),
    [currentUser, activeMembers]
  );

  const filteredMentionMembers = useMemo(() => {
    if (mentionQuery === null) return [];
    if (mentionQuery === '') return allWorkspaceMembers;
    return allWorkspaceMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(mentionQuery) ||
        m.email.toLowerCase().includes(mentionQuery)
    );
  }, [mentionQuery, allWorkspaceMembers]);

  useGSAP(
    () => {
      if (mentionQuery !== null && mentionPopoverRef.current) {
        gsap.fromTo(
          mentionPopoverRef.current,
          { opacity: 0, y: 4, scale: 0.98 },
          { opacity: 1, y: 0, scale: 1, duration: 0.15, ease: 'power2.out' }
        );
      }
    },
    { dependencies: [mentionQuery !== null] }
  );

  const handleSelectMention = (member: WorkspaceMember) => {
    if (!inputRef.current) return;

    const val = inputText;
    const cursorPos = inputRef.current.selectionStart || 0;
    const textBeforeCursor = val.slice(0, cursorPos);
    const textAfterCursor = val.slice(cursorPos);
    const lastAtIdx = textBeforeCursor.lastIndexOf('@');

    if (lastAtIdx !== -1) {
      const newText =
        textBeforeCursor.slice(0, lastAtIdx) + `@${member.name} ` + textAfterCursor;
      setInputText(newText);
      setMentionQuery(null);

      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const newPos = lastAtIdx + member.name.length + 2;
          inputRef.current.setSelectionRange(newPos, newPos);
        }
      }, 10);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mentionQuery !== null && filteredMentionMembers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((idx) => (idx + 1) % filteredMentionMembers.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex(
          (idx) => (idx - 1 + filteredMentionMembers.length) % filteredMentionMembers.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const selected = filteredMentionMembers[mentionIndex];
        if (selected) handleSelectMention(selected);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = (textToSend?: string) => {
    const text = (textToSend !== undefined ? textToSend : inputText).trim();
    if (!text) return;

    const newMessage: ChatMessageItem = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      content: text,
      timestamp: new Date().toISOString(),
      type: 'chat',
    };

    if (privateChatMember) {
      setPrivateThreads((prev) => ({
        ...prev,
        [privateChatMember.id]: [...(prev[privateChatMember.id] || []), newMessage],
      }));
      if (onSendMessage) onSendMessage(text, privateChatMember.id);
    } else {
      setRoomMessages((prev) => [...prev, newMessage]);
      if (onSendMessage) onSendMessage(text);
    }

    setInputText('');
    setMentionQuery(null);
  };

  const handleQuickReaction = (emoji: string) => {
    handleSend(emoji);
  };

  const renderMessageContent = (text: string, _isMe = false) => {
    // Sort all member names by length descending to match full names first (e.g. "Dr. Sarah Chen" before "Sarah")
    const knownNames = allWorkspaceMembers
      .map((m) => m.name.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);

    const escapedNames = knownNames.map((n) =>
      n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );

    // Matches @FullName or @SingleWord, stopping at word boundary/space so following text is never absorbed
    const pattern =
      escapedNames.length > 0
        ? `(@(?:${escapedNames.join('|')}|[A-Za-z0-9_-]+))`
        : `(@[A-Za-z0-9_-]+)`;
    const mentionRegex = new RegExp(pattern, 'g');

    const parts = text.split(mentionRegex);

    return parts.map((part, i) => {
      if (part.startsWith('@')) {
        const rawName = part.slice(1).trim();
        const matchedMember = allWorkspaceMembers.find(
          (m) =>
            m.name.toLowerCase() === rawName.toLowerCase() ||
            m.name.split(' ')[0].toLowerCase() === rawName.toLowerCase()
        );

        const isClickable = matchedMember && matchedMember.id !== currentUser.id;

        return (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isClickable) {
                handleOpenPrivateChat(matchedMember);
              }
            }}
            className={cn(
              'font-bold inline align-baseline transition-colors',
              isClickable
                ? 'text-accent hover:text-accent-hover hover:underline cursor-pointer'
                : 'text-accent cursor-default'
            )}
            title={
              matchedMember
                ? matchedMember.id === currentUser.id
                  ? 'You'
                  : `Open 1:1 chat with ${matchedMember.name}`
                : undefined
            }
          >
            {part}
          </button>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  const activeMessages = privateChatMember
    ? privateThreads[privateChatMember.id] || []
    : roomMessages;

  return (
    <div
      ref={panelRef}
      className={cn(
        'flex flex-col h-full min-h-0 bg-canvas/40 backdrop-blur-md overflow-hidden relative transition-colors duration-200',
        className
      )}
    >
      {/* Top Hairline Header (1:1 Private Chat) */}
      {privateChatMember && (() => {
        const livePrivateMember =
          activeMembers.find((m) => m.id === privateChatMember.id) ?? privateChatMember;
        return (
        <div className="flex items-center justify-between px-3 py-2 border-b border-border/60 shrink-0 bg-surface/60">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleBackToRoomChat}
              className="p-1.5 -ml-1 rounded-lg text-foreground-muted hover:text-foreground hover:bg-surface-subtle transition-colors cursor-pointer"
              title="Back to Room Chat"
              aria-label="Back to room chat"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="relative shrink-0">
              {livePrivateMember.avatarUrl ? (
                <img
                  src={livePrivateMember.avatarUrl}
                  alt={livePrivateMember.name}
                  className="w-7 h-7 rounded-full object-cover border border-border"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-accent-muted border border-accent/40 flex items-center justify-center text-xs text-accent font-semibold">
                  {livePrivateMember.name.charAt(0)}
                </div>
              )}
              <span
                className={cn(
                  'w-2 h-2 rounded-full absolute -bottom-0.5 -right-0.5 ring-1 ring-surface transition-colors',
                  livePrivateMember.isOnline ? 'bg-emerald-400' : 'bg-foreground-muted/40'
                )}
                title={livePrivateMember.isOnline ? 'Online' : 'Offline'}
              />
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-semibold text-foreground truncate">
                {livePrivateMember.name}
              </span>
              <span className="text-xs px-1.5 py-0.5 rounded-md bg-accent-muted border border-accent/30 text-accent font-medium inline-flex items-center gap-1 shrink-0">
                <Lock className="w-3 h-3" />
                1:1
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleBackToRoomChat}
            className="p-1.5 rounded-md text-foreground-muted hover:text-foreground hover:bg-surface-subtle transition-colors cursor-pointer"
            title="Close private chat"
            aria-label="Close private chat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        );
      })()}

      {/* Main Content Area */}
      <div ref={contentAreaRef} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Incoming Direct Message Notification Banner */}
        {incomingDirectAlert && (
          <div className="mx-3 mt-2.5 p-2.5 rounded-xl bg-accent-muted border border-accent/35 text-foreground flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">
                {incomingDirectAlert.senderName}
              </p>
              <p className="text-xs text-foreground-secondary truncate">
                {incomingDirectAlert.content}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const sender = allWorkspaceMembers.find(
                    (m) => m.id === incomingDirectAlert.senderId
                  );
                  if (sender) handleOpenPrivateChat(sender);
                  setIncomingDirectAlert(null);
                }}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-accent text-accent-contrast hover:bg-accent-hover transition-colors cursor-pointer"
              >
                Reply
              </button>
              <button
                type="button"
                onClick={() => setIncomingDirectAlert(null)}
                className="p-1 text-foreground-muted hover:text-foreground rounded transition-colors cursor-pointer"
                title="Dismiss"
                aria-label="Dismiss message alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Tab 1: Members List */}
        {activeTab === 'members' && !privateChatMember ? (
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            <div className="px-1 py-1 flex items-center justify-between text-xs font-medium text-foreground-muted">
              <span>Study group</span>
              <span className="tabular-nums text-foreground-secondary">
                {onlineCount} online
              </span>
            </div>

            {activeMembers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center text-foreground-muted space-y-1.5">
                <Users className="w-6 h-6 text-accent/60" />
                <p className="text-sm font-medium text-foreground-secondary">
                  No other members yet
                </p>
                <p className="text-xs text-foreground-muted max-w-52 leading-relaxed">
                  Share the room code to invite peers to your Pomodoro session.
                </p>
              </div>
            ) : (
              activeMembers.map((member) => {
                const unreadCount = unreadDirect[member.id] || 0;
                return (
                  <div
                    key={member.id}
                    className="group flex items-center justify-between p-2.5 rounded-xl bg-surface-subtle hover:bg-surface-elevated border border-border/60 hover:border-border transition-[background-color,border-color] duration-150 relative"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="w-8 h-8 rounded-lg object-cover border border-border"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-accent-muted border border-accent/40 text-accent flex items-center justify-center font-semibold text-xs">
                            {(member.name || 'M').charAt(0)}
                          </div>
                        )}
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full ring-2 ring-surface absolute -bottom-0.5 -right-0.5 transition-colors',
                            member.isOnline ? 'bg-emerald-400' : 'bg-foreground-muted/40'
                          )}
                          title={member.isOnline ? 'Online' : 'Offline'}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-sm font-medium text-foreground truncate leading-tight">
                            {member.name}
                          </h4>
                          {unreadCount > 0 && (
                            <span className="text-xs font-semibold px-1.5 rounded-full bg-rose-500 text-white tabular-nums">
                              {unreadCount}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 mt-1">
                          {canManageRoles ? (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setRoleMenuOpenMemberId(
                                    roleMenuOpenMemberId === member.id ? null : member.id
                                  )
                                }
                                className={cn(
                                  'text-xs px-2 py-0.5 rounded-md flex items-center gap-1 cursor-pointer transition-colors border font-medium',
                                  member.role === 'OWNER'
                                    ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                    : member.role === 'MODERATOR'
                                    ? 'bg-blue-500/10 text-blue-400 border-blue-500/30 hover:bg-blue-500/20'
                                    : 'bg-surface-elevated text-foreground-secondary hover:text-foreground border-border/60'
                                )}
                                title="Click to manage role"
                              >
                                {member.role === 'OWNER' ? (
                                  <Crown className="w-3 h-3 text-amber-500" />
                                ) : member.role === 'MODERATOR' ? (
                                  <Shield className="w-3 h-3 text-blue-400" />
                                ) : null}
                                <span>{member.title}</span>
                                {member.role !== 'OWNER' && (
                                  <ChevronDown className="w-3 h-3 opacity-60" />
                                )}
                              </button>

                              {roleMenuOpenMemberId === member.id && (
                                <>
                                  <div
                                    className="fixed inset-0 z-40"
                                    onClick={() => setRoleMenuOpenMemberId(null)}
                                  />
                                  <div className="absolute left-0 top-full mt-1 w-48 bg-surface-elevated border border-border rounded-xl shadow-xl p-1 z-50 space-y-0.5 text-xs backdrop-blur-xl">
                                    <div className="px-2 py-1 text-xs font-medium text-foreground-muted border-b border-border/50">
                                      Role: {member.name.split(' ')[0]}
                                    </div>

                                    {member.role !== 'MODERATOR' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRoleMenuOpenMemberId(null);
                                          if (onUpdateMemberRole) {
                                            onUpdateMemberRole(member.id, 'MODERATOR');
                                          }
                                        }}
                                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs text-foreground hover:bg-surface-subtle transition-colors cursor-pointer"
                                      >
                                        <Shield className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                                        <span>Promote to Moderator</span>
                                      </button>
                                    )}

                                    {member.role !== 'MEMBER' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRoleMenuOpenMemberId(null);
                                          if (onUpdateMemberRole) {
                                            onUpdateMemberRole(member.id, 'MEMBER');
                                          }
                                        }}
                                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs text-foreground hover:bg-surface-subtle transition-colors cursor-pointer"
                                      >
                                        <UserCheck className="w-3.5 h-3.5 text-foreground-muted shrink-0" />
                                        <span>Demote to Study Mate</span>
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRoleMenuOpenMemberId(null);
                                        if (
                                          window.confirm(
                                            `Transfer Room Host to ${member.name}? You will step down to Moderator.`
                                          )
                                        ) {
                                          if (onUpdateMemberRole) {
                                            onUpdateMemberRole(member.id, 'OWNER');
                                          }
                                        }
                                      }}
                                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs text-amber-500 hover:bg-amber-500/10 transition-colors cursor-pointer"
                                    >
                                      <Crown className="w-3.5 h-3.5 shrink-0" />
                                      <span>Transfer Room Host</span>
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          ) : (
                            <span
                              className={cn(
                                'text-xs px-2 py-0.5 rounded-md flex items-center gap-1 border font-medium',
                                member.role === 'OWNER'
                                  ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                  : member.role === 'MODERATOR'
                                  ? 'bg-blue-500/10 text-blue-400 border-blue-500/30'
                                  : 'bg-surface-elevated text-foreground-secondary border-border/60'
                              )}
                            >
                              {member.role === 'OWNER' ? (
                                <Crown className="w-3 h-3 text-amber-500" />
                              ) : member.role === 'MODERATOR' ? (
                                <Shield className="w-3 h-3 text-blue-400" />
                              ) : null}
                              <span>{member.title}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleOpenPrivateChat(member)}
                      type="button"
                      className={cn(
                        'h-8 px-2.5 text-xs rounded-lg transition-[background-color,border-color,color] duration-150 cursor-pointer shrink-0 inline-flex items-center gap-1 font-medium border',
                        unreadCount > 0
                          ? 'bg-accent text-accent-contrast border-accent'
                          : 'border-border text-foreground-secondary hover:text-accent hover:border-accent/40 bg-surface-elevated'
                      )}
                      title={`Direct message ${member.name}`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{unreadCount > 0 ? 'Reply' : 'Chat'}</span>
                    </button>
                  </div>
                );
              })
            )}

            {/* Current User Card */}
            <div className="mt-2">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-subtle/80 border border-border/60">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    {currentUser.avatarUrl ? (
                      <img
                        src={currentUser.avatarUrl}
                        alt={currentUser.name}
                        className="w-8 h-8 rounded-lg object-cover border border-border"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-accent-muted border border-accent/40 flex items-center justify-center text-xs text-accent font-semibold">
                        {(currentUser.name || 'U').charAt(0)}
                      </div>
                    )}
                    <span className="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-surface absolute -bottom-0.5 -right-0.5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-medium text-foreground truncate leading-tight">
                      {currentUser.name} (You)
                    </h4>
                    <p className="text-xs text-foreground-muted truncate leading-tight mt-0.5">
                      {currentUser.title}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    'text-xs px-2 py-0.5 rounded-md font-medium border flex items-center gap-1',
                    effectiveRole === 'OWNER'
                      ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                      : effectiveRole === 'MODERATOR'
                      ? 'bg-blue-500/10 text-blue-400 border-blue-500/30'
                      : 'bg-surface-elevated text-foreground-secondary border-border/60'
                  )}
                >
                  {effectiveRole === 'OWNER' && <Crown className="w-3 h-3" />}
                  {effectiveRole === 'MODERATOR' && <Shield className="w-3 h-3" />}
                  <span>
                    {effectiveRole === 'OWNER'
                      ? 'Host'
                      : effectiveRole === 'MODERATOR'
                      ? 'Moderator'
                      : 'Study Mate'}
                  </span>
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* Tab 2: Chronological Chat Feed */
          <div
            ref={feedScrollRef}
            className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 min-h-0 select-text"
          >
            {activeMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full min-h-36 text-center text-foreground-muted space-y-1.5 py-8">
                <MessageSquare className="w-6 h-6 text-accent/60" />
                <p className="text-sm font-medium text-foreground-secondary">
                  {privateChatMember
                    ? `Direct chat with ${privateChatMember.name}`
                    : 'No messages yet'}
                </p>
                <p className="text-xs text-foreground-muted max-w-52 leading-relaxed">
                  Send a note, reaction, or mention someone with @.
                </p>
              </div>
            ) : (
              (() => {
                type FeedEntry =
                  | { kind: 'activity-group'; id: string; items: ChatMessageItem[] }
                  | { kind: 'chat'; item: ChatMessageItem; prevItem: ChatMessageItem | null };

                const feedEntries: FeedEntry[] = [];
                for (let i = 0; i < activeMessages.length; i++) {
                  const msg = activeMessages[i];
                  if (msg.isSystem) {
                    const last = feedEntries[feedEntries.length - 1];
                    if (last && last.kind === 'activity-group') {
                      last.items.push(msg);
                    } else {
                      feedEntries.push({
                        kind: 'activity-group',
                        id: `act-grp-${msg.id}`,
                        items: [msg],
                      });
                    }
                  } else {
                    const prevMsg = i > 0 ? activeMessages[i - 1] : null;
                    feedEntries.push({ kind: 'chat', item: msg, prevItem: prevMsg });
                  }
                }

                const toggleActivityGroup = (groupId: string) => {
                  setExpandedActivityGroups((prev) => {
                    const next = new Set(prev);
                    if (next.has(groupId)) next.delete(groupId);
                    else next.add(groupId);
                    return next;
                  });
                };

                return feedEntries.map((entry) => {
                  if (entry.kind === 'activity-group') {
                    const { id: groupId, items } = entry;
                    if (items.length === 1) {
                      const single = items[0];
                      return (
                        <div key={single.id} className="flex items-center justify-center my-1">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-subtle/70 border border-border/50 text-[11px] text-foreground-muted max-w-[95%]">
                            <Sparkles className="w-3 h-3 text-accent shrink-0" />
                            <span className="truncate">{single.content}</span>
                            <span className="text-foreground-muted/75 tabular-nums shrink-0">
                              {format(new Date(single.timestamp), 'h:mm a')}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    const isExpanded = expandedActivityGroups.has(groupId);
                    const latest = items[items.length - 1];

                    return (
                      <div key={groupId} className="flex flex-col items-center my-1.5 gap-1">
                        <button
                          type="button"
                          onClick={() => toggleActivityGroup(groupId)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-subtle/80 hover:bg-surface-elevated border border-border/60 text-[11px] text-foreground-secondary hover:text-foreground transition-colors cursor-pointer"
                          title={isExpanded ? 'Collapse updates' : 'Expand room updates'}
                        >
                          <Sparkles className="w-3 h-3 text-accent shrink-0" />
                          <span className="font-medium">{items.length} room updates</span>
                          <span className="text-foreground-muted/75 tabular-nums">
                            {format(new Date(latest.timestamp), 'h:mm a')}
                          </span>
                          <ChevronDown
                            className={cn(
                              'w-3 h-3 text-foreground-muted transition-transform duration-150',
                              isExpanded && 'rotate-180'
                            )}
                          />
                        </button>

                        {isExpanded && (
                          <div className="w-full max-w-[95%] rounded-xl bg-surface-subtle/60 border border-border/50 px-2.5 py-1.5 space-y-1">
                            {items.map((act) => (
                              <div
                                key={act.id}
                                className="flex items-center justify-between gap-2 text-[11px] text-foreground-muted"
                              >
                                <span className="truncate">{act.content}</span>
                                <span className="text-[10px] text-foreground-muted/75 tabular-nums shrink-0">
                                  {format(new Date(act.timestamp), 'h:mm a')}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const msg = entry.item;
                  const prevMsg = entry.prevItem;
                  const isMe = msg.senderId === currentUser.id;
                  const isSameSenderAsPrev =
                    !prevMsg?.isSystem &&
                    prevMsg?.senderId === msg.senderId &&
                    Math.abs(new Date(msg.timestamp).getTime() - new Date(prevMsg.timestamp).getTime()) < 120000;

                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        'flex flex-col max-w-[85%]',
                        isMe ? 'ml-auto items-end' : 'mr-auto items-start',
                        isSameSenderAsPrev ? 'mt-0.5' : 'mt-2.5'
                      )}
                    >
                      {!isSameSenderAsPrev && (
                        <div className="flex items-center gap-2 text-xs text-foreground-muted px-1 mb-1">
                          <span className={cn('font-medium', isMe ? 'text-accent' : 'text-foreground-secondary')}>
                            {isMe ? 'You' : msg.senderName}
                        </span>
                        <span className="tabular-nums text-foreground-muted">
                          {format(new Date(msg.timestamp), 'h:mm a')}
                        </span>
                      </div>
                    )}

                    <div
                      className={cn(
                        'rounded-2xl px-3.5 py-2 text-sm leading-relaxed wrap-break-word',
                        isMe
                          ? 'bg-accent-muted text-foreground border border-accent/35 rounded-tr-xs'
                          : 'bg-surface-subtle text-foreground rounded-tl-xs border border-border/70'
                      )}
                    >
                      {renderMessageContent(msg.content, isMe)}
                    </div>
                  </div>
                );
                });
              })()
            )}
          </div>
        )}
      </div>

      {/* Bottom Message Input Strip */}
      <div className="p-2.5 sm:p-3 border-t border-border/60 shrink-0 space-y-2 relative bg-surface/60">
        {/* Mention Autocomplete Popover */}
        {mentionQuery !== null && filteredMentionMembers.length > 0 && (
          <div
            ref={mentionPopoverRef}
            className="absolute bottom-full mb-2 left-2.5 right-2.5 bg-surface-elevated/95 border border-accent/40 rounded-xl shadow-2xl p-1.5 z-50 space-y-1 backdrop-blur-xl"
          >
            <div className="px-2 py-1 border-b border-border/60 flex items-center justify-between text-xs text-foreground-muted">
              <span className="flex items-center gap-1 font-medium text-accent">
                <AtSign className="w-3.5 h-3.5" />
                <span>Mention study mate</span>
              </span>
              <span>↑↓ navigate, Enter to select</span>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-0.5">
              {filteredMentionMembers.map((member, index) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleSelectMention(member)}
                  className={cn(
                    'w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer',
                    index === mentionIndex
                      ? 'bg-accent text-accent-contrast'
                      : 'hover:bg-surface text-foreground'
                  )}
                >
                  <div className="relative shrink-0">
                    {member.avatarUrl ? (
                      <img
                        src={member.avatarUrl}
                        alt={member.name}
                        className="w-5 h-5 rounded-full object-cover border border-white/20"
                      />
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center font-semibold text-xs">
                        {(member.name || 'M').charAt(0)}
                      </div>
                    )}
                    <span
                      className={cn(
                        'w-1.5 h-1.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-1 ring-surface',
                        member.isOnline ? 'bg-emerald-400' : 'bg-foreground-muted/40'
                      )}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate">{member.name}</span>
                      <span className="text-xs opacity-80">
                        {member.title}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick Reaction Emojis Bar */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleQuickReaction(emoji)}
              className="w-8 h-8 rounded-lg hover:bg-surface-elevated text-sm flex items-center justify-center transition-transform hover:scale-110 active:scale-95 cursor-pointer select-none shrink-0"
              title={`React with ${emoji}`}
              aria-label={`React with ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Message Input Box & Send Button */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="text"
              placeholder={
                privateChatMember
                  ? `Message ${privateChatMember.name}...`
                  : 'Message room (type @ to mention)...'
              }
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              className="w-full h-10 pl-3.5 pr-3 text-sm text-foreground placeholder:text-foreground-muted bg-surface-subtle border border-border rounded-xl focus:border-accent focus:outline-hidden transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={() => handleSend()}
            disabled={!inputText.trim()}
            className={cn(
              'h-10 w-10 rounded-xl flex items-center justify-center transition-[background-color,color,transform] duration-150 cursor-pointer active:scale-95 shrink-0',
              inputText.trim()
                ? 'bg-accent hover:bg-accent-hover text-accent-contrast'
                : 'bg-surface-subtle text-foreground-muted cursor-not-allowed border border-border/60'
            )}
            title="Send Message (Enter)"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
