import crypto from 'crypto';
import { prisma } from '../config/prisma';
import { RoomRole, TimerPhase, TimerStatus } from '@prisma/client';
import {
  CreateRoomInput,
  UpdateRoomInput,
  StudyRoom,
  RoomStatePayload,
  SOCKET_EVENTS,
  AuthoritativeTimerState,
} from '../shared';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors';
import { TimerService } from './timerService';
import { RoomActivityService } from './activityMemory';
import type { Server as SocketIOServer } from 'socket.io';

export class RoomService {
  private static io: SocketIOServer | null = null;

  static setSocketServer(io: SocketIOServer) {
    this.io = io;
  }

  private static async evictUserFromRoomSockets(roomId: string, userId: string): Promise<void> {
    TimerService.unregisterParticipant(roomId, userId);
    if (!this.io) return;
    try {
      const sockets = await this.io.in(`room:${roomId}`).fetchSockets();
      for (const s of sockets) {
        if ((s.data as any)?.user?.id === userId) {
          s.leave(`room:${roomId}`);
          (s.data as any)?.joinedRooms?.delete(roomId);
        }
      }
    } catch {
      // Ignore socket eviction errors
    }
  }

  private static generateInviteCode(): string {
    return crypto.randomBytes(6).toString('hex').toUpperCase(); // 12 characters (48 bits entropy)
  }

  static async createRoom(userId: string, input: CreateRoomInput): Promise<StudyRoom> {
    let inviteCode = this.generateInviteCode();

    // Ensure uniqueness
    while (await prisma.studyRoom.findUnique({ where: { inviteCode } })) {
      inviteCode = this.generateInviteCode();
    }

    const room = await prisma.studyRoom.create({
      data: {
        name: input.name,
        description: input.description,
        isPrivate: input.isPrivate ?? false,
        focusDuration: input.focusDuration ?? 25 * 60,
        shortBreakDuration: input.shortBreakDuration ?? 5 * 60,
        longBreakDuration: input.longBreakDuration ?? 15 * 60,
        cyclesBeforeLongBreak: input.cyclesBeforeLongBreak ?? 4,
        inviteCode,
        ownerId: userId,
        members: {
          create: {
            userId,
            role: RoomRole.OWNER,
          },
        },
        timerState: {
          create: {
            phase: TimerPhase.FOCUS,
            status: TimerStatus.IDLE,
            remainingSeconds: input.focusDuration ?? 25 * 60,
            totalPhaseDuration: input.focusDuration ?? 25 * 60,
            currentCycle: 1,
          },
        },
      },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            bio: true,
            createdAt: true,
          },
        },
        _count: {
          select: { members: true },
        },
      },
    });

    return {
      id: room.id,
      name: room.name,
      description: room.description,
      inviteCode: room.inviteCode,
      isPrivate: room.isPrivate,
      focusDuration: room.focusDuration,
      shortBreakDuration: room.shortBreakDuration,
      longBreakDuration: room.longBreakDuration,
      cyclesBeforeLongBreak: room.cyclesBeforeLongBreak,
      ownerId: room.ownerId,
      owner: this.sanitizeUser(room.owner, userId),
      memberCount: room._count.members,
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
    };
  }

  static async getRoomsForUser(userId: string): Promise<StudyRoom[]> {
    const rooms = await prisma.studyRoom.findMany({
      where: {
        OR: [
          { members: { some: { userId } } },
          { isPrivate: false },
        ],
      },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            bio: true,
            createdAt: true,
          },
        },
        _count: {
          select: { members: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return rooms.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      inviteCode: r.inviteCode,
      isPrivate: r.isPrivate,
      focusDuration: r.focusDuration,
      shortBreakDuration: r.shortBreakDuration,
      longBreakDuration: r.longBreakDuration,
      cyclesBeforeLongBreak: r.cyclesBeforeLongBreak,
      ownerId: r.ownerId,
      owner: {
        ...r.owner,
        // Avoid exposing other users' email addresses in room list responses
        email: r.ownerId === userId ? r.owner.email : '',
        createdAt: r.owner.createdAt.toISOString(),
      },
      memberCount: r._count.members,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  static async findRoomByIdOrCode(roomIdOrCode: string) {
    return prisma.studyRoom.findFirst({
      where: {
        OR: [
          { id: roomIdOrCode },
          { inviteCode: roomIdOrCode.toUpperCase() },
        ],
      },
    });
  }

  static async assertCanReadRoom(roomIdOrCode: string, userId: string): Promise<string> {
    const room = await this.findRoomByIdOrCode(roomIdOrCode);
    if (!room) {
      throw new NotFoundError('Study room not found');
    }

    if (!room.isPrivate) {
      return room.id;
    }

    const member = await prisma.roomMember.findUnique({
      where: {
        roomId_userId: { roomId: room.id, userId },
      },
    });

    if (!member) {
      throw new ForbiddenError('You are not a member of this private room');
    }

    return room.id;
  }

  private static sanitizeUser(u: {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
    bio: string | null;
    createdAt: Date;
  }, requestingUserId: string) {
    return {
      id: u.id,
      email: u.id === requestingUserId ? u.email : '',
      name: u.name,
      avatarUrl: u.avatarUrl,
      bio: u.bio,
      createdAt: u.createdAt.toISOString(),
    };
  }

  static async getRoomDetails(
    roomIdOrCode: string,
    userId: string,
    autoJoinPublic = false
  ): Promise<RoomStatePayload> {
    const room = await prisma.studyRoom.findFirst({
      where: {
        OR: [
          { id: roomIdOrCode },
          { inviteCode: roomIdOrCode.toUpperCase() },
        ],
      },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            bio: true,
            createdAt: true,
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true,
                avatarUrl: true,
                bio: true,
                createdAt: true,
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
        tasks: {
          include: {
            createdBy: {
              select: {
                id: true,
                email: true,
                name: true,
                avatarUrl: true,
                bio: true,
                createdAt: true,
              },
            },
            assignee: {
              select: {
                id: true,
                email: true,
                name: true,
                avatarUrl: true,
                bio: true,
                createdAt: true,
              },
            },
            assignees: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    name: true,
                    avatarUrl: true,
                    bio: true,
                    createdAt: true,
                  },
                },
              },
              orderBy: { assignedAt: 'asc' },
            },
          },
          orderBy: [{ status: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
        },
      },
    });

    if (!room) {
      throw new NotFoundError('Study room not found');
    }

    const roomId = room.id;

    // Verify membership
    let member = room.members.find((m) => m.userId === userId);
    if (!member && !room.isPrivate) {
      if (!autoJoinPublic) {
        throw new ForbiddenError('Join this room to access its details');
      }
      // Re-verify against database in case member was created concurrently
      member = (await prisma.roomMember.findUnique({
        where: {
          roomId_userId: { roomId, userId },
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true,
              avatarUrl: true,
              bio: true,
              createdAt: true,
            },
          },
        },
      })) as any;

      if (!member) {
        try {
          member = (await prisma.roomMember.create({
            data: {
              roomId,
              userId,
              role: RoomRole.MEMBER,
            },
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                  name: true,
                  avatarUrl: true,
                  bio: true,
                  createdAt: true,
                },
              },
            },
          })) as any;
        } catch {
          // If created concurrently in another thread, read the created member
          member = (await prisma.roomMember.findUnique({
            where: {
              roomId_userId: { roomId, userId },
            },
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                  name: true,
                  avatarUrl: true,
                  bio: true,
                  createdAt: true,
                },
              },
            },
          })) as any;
        }
      }

      if (member && !room.members.some((m) => m.userId === userId)) {
        room.members.push(member as any);
      }
    } else if (!member) {
      throw new ForbiddenError('You are not a member of this private room');
    }

    const timerState = await TimerService.getAuthoritativeState(roomId);
    const activeParticipants = TimerService.getActiveParticipants(roomId);

    return {
      room: {
        id: room.id,
        name: room.name,
        description: room.description,
        inviteCode: room.inviteCode,
        isPrivate: room.isPrivate,
        focusDuration: room.focusDuration,
        shortBreakDuration: room.shortBreakDuration,
        longBreakDuration: room.longBreakDuration,
        cyclesBeforeLongBreak: room.cyclesBeforeLongBreak,
        ownerId: room.ownerId,
        owner: this.sanitizeUser(room.owner, userId),
        memberCount: room.members.length,
        createdAt: room.createdAt.toISOString(),
        updatedAt: room.updatedAt.toISOString(),
      },
      role: member ? (member.role as any) : 'MEMBER',
      members: room.members.map((m) => ({
        id: m.id,
        roomId: m.roomId,
        userId: m.userId,
        role: m.role as any,
        user: this.sanitizeUser(m.user, userId),
        joinedAt: m.joinedAt.toISOString(),
        lastActiveAt: m.lastActiveAt.toISOString(),
        isOnline: activeParticipants.includes(m.userId),
      })),
      timerState,
      tasks: room.tasks.map((t) => {
        const mappedAssignees =
          t.assignees && t.assignees.length > 0
            ? t.assignees.map((a) => this.sanitizeUser(a.user, userId))
            : t.assignee
              ? [this.sanitizeUser(t.assignee, userId)]
              : [];

        return {
          id: t.id,
          roomId: t.roomId,
          title: t.title,
          description: t.description,
          status: t.status as any,
          priority: t.priority as any,
          assigneeId: mappedAssignees[0]?.id ?? t.assigneeId,
          assignee: mappedAssignees[0] ?? null,
          assigneeIds: mappedAssignees.map((u) => u.id),
          assignees: mappedAssignees,
          createdById: t.createdById,
          createdBy: this.sanitizeUser(t.createdBy, userId),
          dueDate: t.dueDate ? t.dueDate.toISOString() : null,
          position: t.position,
          createdAt: t.createdAt.toISOString(),
          updatedAt: t.updatedAt.toISOString(),
        };
      }),
      recentActivities: RoomActivityService.getRecentActivities(roomId),
    };
  }

  static async joinRoomByCode(userId: string, inviteCode: string): Promise<StudyRoom> {
    const room = await prisma.studyRoom.findUnique({
      where: { inviteCode: inviteCode.toUpperCase() },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            bio: true,
            createdAt: true,
          },
        },
        _count: { select: { members: true } },
      },
    });

    if (!room) {
      throw new NotFoundError('Invalid invite code');
    }

    const existingMember = await prisma.roomMember.findUnique({
      where: {
        roomId_userId: { roomId: room.id, userId },
      },
    });

    if (!existingMember) {
      try {
        await prisma.roomMember.create({
          data: {
            roomId: room.id,
            userId,
            role: RoomRole.MEMBER,
          },
        });
      } catch {
        // Ignored if joined concurrently
      }
    }

    return {
      id: room.id,
      name: room.name,
      description: room.description,
      inviteCode: room.inviteCode,
      isPrivate: room.isPrivate,
      focusDuration: room.focusDuration,
      shortBreakDuration: room.shortBreakDuration,
      longBreakDuration: room.longBreakDuration,
      cyclesBeforeLongBreak: room.cyclesBeforeLongBreak,
      ownerId: room.ownerId,
      owner: this.sanitizeUser(room.owner, userId),
      memberCount: room._count.members + (existingMember ? 0 : 1),
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
    };
  }

  static async leaveRoom(roomId: string, userId: string): Promise<void> {
    const room = await this.findRoomByIdOrCode(roomId);

    // If the room doesn't exist, the user is already not a member
    if (!room) return;

    if (room.ownerId === userId) {
      throw new BadRequestError(
        'Room owners cannot leave their own room. Transfer ownership or delete the room.'
      );
    }

    // Idempotent delete: deleteMany will not throw P2025 error if record is not found
    const deleted = await prisma.roomMember.deleteMany({
      where: {
        roomId: room.id,
        userId,
      },
    });

    await this.evictUserFromRoomSockets(room.id, userId);

    if (deleted.count > 0) {
      const leavingUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { name: true },
      });
      const userName = leavingUser?.name || 'Member';

      if (this.io) {
        this.io.to(`room:${room.id}`).emit(SOCKET_EVENTS.SERVER.ROOM_PARTICIPANT_LEFT, {
          userId,
          userName,
          roomId: room.id,
          removed: true,
        });
      }

      RoomActivityService.broadcastActivity(room.id, {
        userId,
        userName,
        action: 'MEMBER_LEFT',
        details: `${userName} left the room`,
      });
    }
  }

  static async updateRoom(
    roomId: string,
    userId: string,
    input: UpdateRoomInput
  ): Promise<StudyRoom> {
    const room = await this.findRoomByIdOrCode(roomId);

    if (!room) throw new NotFoundError('Room not found');

    if (room.ownerId !== userId) {
      throw new ForbiddenError('Only the room owner can update room settings');
    }

    // Rotate inviteCode when transitioning from public to private so prior public viewers cannot rejoin
    let rotatedInviteCode: string | undefined;
    if (input.isPrivate === true && !room.isPrivate) {
      rotatedInviteCode = this.generateInviteCode();
      while (await prisma.studyRoom.findUnique({ where: { inviteCode: rotatedInviteCode } })) {
        rotatedInviteCode = this.generateInviteCode();
      }
    }

    const updated = await prisma.studyRoom.update({
      where: { id: room.id },
      data: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isPrivate !== undefined ? { isPrivate: input.isPrivate } : {}),
        ...(rotatedInviteCode ? { inviteCode: rotatedInviteCode } : {}),
        ...(input.focusDuration ? { focusDuration: input.focusDuration } : {}),
        ...(input.shortBreakDuration ? { shortBreakDuration: input.shortBreakDuration } : {}),
        ...(input.longBreakDuration ? { longBreakDuration: input.longBreakDuration } : {}),
        ...(input.cyclesBeforeLongBreak ? { cyclesBeforeLongBreak: input.cyclesBeforeLongBreak } : {}),
      },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            bio: true,
            createdAt: true,
          },
        },
        _count: { select: { members: true } },
      },
    });

    // Sync idle timerState if timer durations changed
    let updatedTimerState: AuthoritativeTimerState | undefined;
    const durationsChanged =
      input.focusDuration !== undefined ||
      input.shortBreakDuration !== undefined ||
      input.longBreakDuration !== undefined;

    if (durationsChanged) {
      const currentTimer = await prisma.timerState.findUnique({
        where: { roomId: updated.id },
      });
      if (currentTimer && currentTimer.status === TimerStatus.IDLE) {
        const newPhaseDuration =
          currentTimer.phase === TimerPhase.FOCUS
            ? updated.focusDuration
            : currentTimer.phase === TimerPhase.SHORT_BREAK
              ? updated.shortBreakDuration
              : updated.longBreakDuration;

        if (newPhaseDuration !== currentTimer.totalPhaseDuration) {
          await prisma.timerState.update({
            where: { roomId: updated.id },
            data: {
              remainingSeconds: newPhaseDuration,
              totalPhaseDuration: newPhaseDuration,
            },
          });
          updatedTimerState = await TimerService.getAuthoritativeState(updated.id);
        }
      }
    }

    const formattedRoom: StudyRoom = {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      inviteCode: updated.inviteCode,
      isPrivate: updated.isPrivate,
      focusDuration: updated.focusDuration,
      shortBreakDuration: updated.shortBreakDuration,
      longBreakDuration: updated.longBreakDuration,
      cyclesBeforeLongBreak: updated.cyclesBeforeLongBreak,
      ownerId: updated.ownerId,
      owner: this.sanitizeUser(updated.owner, userId),
      memberCount: updated._count.members,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };

    RoomActivityService.broadcastActivity(updated.id, {
      userId,
      userName: updated.owner.name,
      action: 'ROOM_UPDATED',
      details: `${updated.owner.name} updated room settings`,
    });

    if (this.io) {
      const broadcastRoom = {
        ...formattedRoom,
        owner: this.sanitizeUser(updated.owner, ''),
      };
      this.io.to(`room:${updated.id}`).emit(SOCKET_EVENTS.SERVER.ROOM_UPDATED, {
        room: broadcastRoom,
        ...(updatedTimerState ? { timerState: updatedTimerState } : {}),
      });
      if (updatedTimerState) {
        this.io.to(`room:${updated.id}`).emit(SOCKET_EVENTS.SERVER.TIMER_STATE, updatedTimerState);
      }
    }

    return formattedRoom;
  }

  static async deleteRoom(roomId: string, userId: string): Promise<void> {
    const room = await this.findRoomByIdOrCode(roomId);

    if (!room) throw new NotFoundError('Room not found');

    if (room.ownerId !== userId) {
      throw new ForbiddenError('Only the room owner can delete the room');
    }

    const targetRoomId = room.id;

    // Explicit cascading delete in transaction to guarantee zero foreign key violations
    // and zero orphaned records, regardless of whether the Postgres DB has cascades configured.
    await prisma.$transaction([
      prisma.task.deleteMany({ where: { roomId: targetRoomId } }),
      prisma.pomodoroRecord.deleteMany({ where: { roomId: targetRoomId } }),
      prisma.timerState.deleteMany({ where: { roomId: targetRoomId } }),
      prisma.studySession.deleteMany({ where: { roomId: targetRoomId } }),
      prisma.roomMember.deleteMany({ where: { roomId: targetRoomId } }),
      prisma.studyRoom.delete({ where: { id: targetRoomId } }),
    ]);

    TimerService.cleanupRoom(targetRoomId);
    RoomActivityService.clearRoom(targetRoomId);
  }

  static async updateMemberRole(
    roomId: string,
    targetUserId: string,
    newRole: RoomRole,
    requestingUserId: string
  ): Promise<{ previousRole: RoomRole; newRole: RoomRole; newOwnerId?: string }> {
    const room = await this.findRoomByIdOrCode(roomId);

    if (!room) throw new NotFoundError('Room not found');

    if (room.ownerId !== requestingUserId) {
      throw new ForbiddenError('Only the room owner can manage roles');
    }

    if (targetUserId === requestingUserId) {
      throw new BadRequestError('Cannot change your own role directly');
    }

    const targetMember = await prisma.roomMember.findUnique({
      where: {
        roomId_userId: { roomId: room.id, userId: targetUserId },
      },
    });

    if (!targetMember) {
      throw new NotFoundError('Target user is not a member of this room');
    }

    const previousRole = targetMember.role;

    if (newRole === RoomRole.OWNER) {
      // Transfer room ownership to target user and demote old owner to MODERATOR
      await prisma.$transaction([
        prisma.studyRoom.update({
          where: { id: room.id },
          data: { ownerId: targetUserId },
        }),
        prisma.roomMember.update({
          where: { roomId_userId: { roomId: room.id, userId: targetUserId } },
          data: { role: RoomRole.OWNER },
        }),
        prisma.roomMember.update({
          where: { roomId_userId: { roomId: room.id, userId: requestingUserId } },
          data: { role: RoomRole.MODERATOR },
        }),
      ]);

      return {
        previousRole,
        newRole: RoomRole.OWNER,
        newOwnerId: targetUserId,
      };
    } else {
      await prisma.roomMember.update({
        where: {
          roomId_userId: { roomId: room.id, userId: targetUserId },
        },
        data: { role: newRole },
      });

      return {
        previousRole,
        newRole,
      };
    }
  }

  static async kickMember(
    roomId: string,
    targetUserId: string,
    requestingUserId: string
  ): Promise<void> {
    const room = await this.findRoomByIdOrCode(roomId);

    if (!room) throw new NotFoundError('Room not found');

    const requesterMember = await prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId: room.id, userId: requestingUserId } },
    });

    if (!requesterMember || requesterMember.role === RoomRole.MEMBER) {
      throw new ForbiddenError('Only owner and moderators can remove members');
    }

    if (targetUserId === room.ownerId) {
      throw new BadRequestError('Cannot kick the room owner');
    }

    const targetMember = await prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId: room.id, userId: targetUserId } },
    });

    if (!targetMember) {
      return;
    }

    if (requesterMember.role === RoomRole.MODERATOR && targetMember.role !== RoomRole.MEMBER) {
      throw new ForbiddenError('Moderators can only remove regular members');
    }

    await prisma.roomMember.deleteMany({
      where: {
        roomId: room.id,
        userId: targetUserId,
      },
    });

    // Rotate invite code on private rooms so a kicked member cannot rejoin using the old code
    if (room.isPrivate) {
      let rotatedInviteCode = this.generateInviteCode();
      while (await prisma.studyRoom.findUnique({ where: { inviteCode: rotatedInviteCode } })) {
        rotatedInviteCode = this.generateInviteCode();
      }
      await prisma.studyRoom.update({
        where: { id: room.id },
        data: { inviteCode: rotatedInviteCode },
      });
    }

    await this.evictUserFromRoomSockets(room.id, targetUserId);
  }
}
