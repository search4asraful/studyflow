import { prisma } from '../config/prisma';
import { CreateTaskInput, UpdateTaskInput, Task, SOCKET_EVENTS } from '../shared';
import { ForbiddenError, NotFoundError, ConflictError } from '../utils/errors';
import { RoomActivityService } from './activityMemory';
import { RoomRole, TaskStatus } from '@prisma/client';
import type { Server as SocketIOServer } from 'socket.io';

const USER_SELECT = {
  id: true,
  name: true,
  avatarUrl: true,
  bio: true,
  createdAt: true,
} as const;

const TASK_INCLUDE = {
  createdBy: { select: USER_SELECT },
  assignee: { select: USER_SELECT },
  assignees: {
    include: { user: { select: USER_SELECT } },
    orderBy: { assignedAt: 'asc' as const },
  },
} as const;

export class TaskService {
  private static io: SocketIOServer | null = null;

  static setSocketServer(io: SocketIOServer) {
    this.io = io;
  }

  private static resolveAssigneeIds(input: {
    assigneeId?: string | null;
    assigneeIds?: string[];
  }): string[] | undefined {
    if (input.assigneeIds !== undefined) {
      return Array.from(new Set(input.assigneeIds.filter(Boolean)));
    }
    if (input.assigneeId !== undefined) {
      return input.assigneeId ? [input.assigneeId] : [];
    }
    return undefined;
  }

  private static canAssignMultiple(role: RoomRole): boolean {
    return role === RoomRole.OWNER || role === RoomRole.MODERATOR;
  }

  private static formatTask(t: any): Task {
    const mappedAssignees =
      t.assignees && t.assignees.length > 0
        ? t.assignees.map((a: any) => ({
            ...a.user,
            email: '',
            createdAt: a.user.createdAt.toISOString(),
          }))
        : t.assignee
          ? [
              {
                ...t.assignee,
                email: '',
                createdAt: t.assignee.createdAt.toISOString(),
              },
            ]
          : [];

    return {
      id: t.id,
      roomId: t.roomId,
      title: t.title,
      description: t.description,
      status: t.status as any,
      priority: t.priority as any,
      assigneeId: mappedAssignees[0]?.id ?? t.assigneeId ?? null,
      assignee: mappedAssignees[0] ?? null,
      assigneeIds: mappedAssignees.map((u: any) => u.id),
      assignees: mappedAssignees,
      createdById: t.createdById,
      createdBy: t.createdBy
        ? {
            ...t.createdBy,
            email: '',
            createdAt: t.createdBy.createdAt.toISOString(),
          }
        : undefined,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      position: t.position,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  }

  static async createTask(userId: string, input: CreateTaskInput): Promise<Task> {
    // Assert room membership
    const membership = await prisma.roomMember.findUnique({
      where: {
        roomId_userId: { roomId: input.roomId, userId },
      },
      include: { user: true },
    });

    if (!membership) {
      throw new ForbiddenError('You must be a member of this room to create tasks');
    }

    const targetAssigneeIds = this.resolveAssigneeIds(input) ?? [];

    if (targetAssigneeIds.length > 1 && !this.canAssignMultiple(membership.role)) {
      throw new ForbiddenError(
        'Only the room host or moderator can assign a task to multiple people'
      );
    }

    // Ensure all assignees belong to the same room
    if (targetAssigneeIds.length > 0) {
      const assigneeMembers = await prisma.roomMember.findMany({
        where: {
          roomId: input.roomId,
          userId: { in: targetAssigneeIds },
        },
        select: { userId: true },
      });
      if (assigneeMembers.length !== targetAssigneeIds.length) {
        throw new ForbiddenError('All assignees must be members of this room');
      }
    }

    const task = await prisma.task.create({
      data: {
        roomId: input.roomId,
        title: input.title,
        description: input.description,
        status: input.status as TaskStatus,
        priority: input.priority as any,
        assigneeId: targetAssigneeIds[0] || null,
        assignees:
          targetAssigneeIds.length > 0
            ? { create: targetAssigneeIds.map((uid) => ({ userId: uid })) }
            : undefined,
        createdById: userId,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        position: input.position ?? 0,
      },
      include: TASK_INCLUDE,
    });

    const notifyTargets = targetAssigneeIds.filter((uid) => uid !== userId);
    if (notifyTargets.length > 0) {
      await prisma.notification.createMany({
        data: notifyTargets.map((uid) => ({
          userId: uid,
          title: 'New Task Assigned',
          message: `You were assigned to task: "${task.title}"`,
          type: 'TASK_ASSIGNED',
        })),
      });
    }

    // Broadcast live ephemeral room activity via socket (zero database writes)
    RoomActivityService.broadcastActivity(input.roomId, {
      userId,
      userName: membership.user.name,
      action: 'TASK_CREATED',
      details: `${membership.user.name} added task: "${task.title}"`,
    });

    const formatted = this.formatTask(task);

    // Broadcast to room via Socket.IO
    if (this.io) {
      this.io.to(`room:${input.roomId}`).emit(SOCKET_EVENTS.SERVER.TASK_CREATED, formatted);
    }

    return formatted;
  }

  static async updateTask(
    taskId: string,
    userId: string,
    input: UpdateTaskInput
  ): Promise<Task> {
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        room: { include: { members: true } },
        assignees: true,
      },
    });

    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    // Must be room member
    const userMember = existing.room.members.find((m) => m.userId === userId);
    if (!userMember) {
      throw new ForbiddenError('You are not a member of this room');
    }

    const isAssignedToUser =
      existing.assigneeId === userId ||
      existing.assignees.some((a) => a.userId === userId);

    const canManage =
      existing.createdById === userId ||
      isAssignedToUser ||
      userMember.role === RoomRole.OWNER ||
      userMember.role === RoomRole.MODERATOR;

    // Non-privileged members may only self-claim an unassigned task without altering other fields
    const isSelfClaimOnly =
      !canManage &&
      existing.assigneeId === null &&
      existing.assignees.length === 0 &&
      input.assigneeId === userId &&
      input.assigneeIds === undefined &&
      input.title === undefined &&
      input.description === undefined &&
      input.status === undefined &&
      input.priority === undefined &&
      input.dueDate === undefined &&
      input.position === undefined;

    if (isSelfClaimOnly) {
      return this.claimTask(taskId, userId);
    }

    if (!canManage) {
      throw new ForbiddenError(
        'Only the task creator, assignee, room host, or moderator can edit or move this task'
      );
    }

    const targetAssigneeIds = this.resolveAssigneeIds(input);

    if (targetAssigneeIds !== undefined) {
      if (targetAssigneeIds.length > 1 && !this.canAssignMultiple(userMember.role)) {
        throw new ForbiddenError(
          'Only the room host or moderator can assign a task to multiple people'
        );
      }
      const memberIds = new Set(existing.room.members.map((m) => m.userId));
      const allValid = targetAssigneeIds.every((uid) => memberIds.has(uid));
      if (!allValid) {
        throw new ForbiddenError('All assignees must be members of this room');
      }
    }

    const oldStatus = existing.status;
    const oldAssigneeIds =
      existing.assignees.length > 0
        ? existing.assignees.map((a) => a.userId)
        : existing.assigneeId
          ? [existing.assigneeId]
          : [];

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        ...(input.title ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.status ? { status: input.status as TaskStatus } : {}),
        ...(input.priority ? { priority: input.priority as any } : {}),
        ...(targetAssigneeIds !== undefined
          ? {
              assigneeId: targetAssigneeIds[0] ?? null,
              assignees: {
                deleteMany: {},
                ...(targetAssigneeIds.length > 0
                  ? { create: targetAssigneeIds.map((uid) => ({ userId: uid })) }
                  : {}),
              },
            }
          : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
          : {}),
        ...(input.position !== undefined ? { position: input.position } : {}),
      },
      include: TASK_INCLUDE,
    });

    // Check if status changed
    if (input.status && input.status !== oldStatus) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
      RoomActivityService.broadcastActivity(existing.roomId, {
        userId,
        userName: user?.name || 'Member',
        action: input.status === 'COMPLETED' ? 'TASK_COMPLETED' : 'TASK_STATUS_CHANGED',
        details: `${user?.name || 'Member'} moved "${updated.title}" to ${input.status.replace('_', ' ')}`,
      });
    } else if (input.title || input.description || input.priority) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
      RoomActivityService.broadcastActivity(existing.roomId, {
        userId,
        userName: user?.name || 'Member',
        action: 'TASK_UPDATED',
        details: `${user?.name || 'Member'} updated task "${updated.title}"`,
      });
    }

    // Notify newly added assignees
    if (targetAssigneeIds !== undefined) {
      const newlyAssigned = targetAssigneeIds.filter(
        (uid) => !oldAssigneeIds.includes(uid) && uid !== userId
      );
      if (newlyAssigned.length > 0) {
        await prisma.notification.createMany({
          data: newlyAssigned.map((uid) => ({
            userId: uid,
            title: 'New Task Assigned',
            message: `You were assigned to task: "${updated.title}"`,
            type: 'TASK_ASSIGNED',
          })),
        });
      }
    }

    const formatted = this.formatTask(updated);

    // Broadcast to room via Socket.IO
    if (this.io) {
      this.io.to(`room:${existing.roomId}`).emit(SOCKET_EVENTS.SERVER.TASK_UPDATED, formatted);
    }

    return formatted;
  }

  static async deleteTask(taskId: string, userId: string): Promise<void> {
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      include: { room: { include: { members: true } } },
    });

    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    // Can delete if creator OR room owner OR moderator
    const userMember = existing.room.members.find((m) => m.userId === userId);
    if (!userMember) {
      throw new ForbiddenError('You are not a member of this room');
    }

    const canDelete =
      existing.createdById === userId ||
      userMember.role === RoomRole.OWNER ||
      userMember.role === RoomRole.MODERATOR;

    if (!canDelete) {
      throw new ForbiddenError('Insufficient permissions to delete this task');
    }

    await prisma.task.delete({
      where: { id: taskId },
    });

    // Broadcast deletion and activity via socket
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    RoomActivityService.broadcastActivity(existing.roomId, {
      userId,
      userName: user?.name || 'Member',
      action: 'TASK_DELETED',
      details: `${user?.name || 'Member'} deleted task "${existing.title}"`,
    });

    if (this.io) {
      this.io.to(`room:${existing.roomId}`).emit(SOCKET_EVENTS.SERVER.TASK_DELETED, {
        id: taskId,
        roomId: existing.roomId,
      });
    }
  }

  static async getUserTasks(userId: string): Promise<Task[]> {
    const tasks = await prisma.task.findMany({
      where: {
        OR: [
          { assigneeId: userId },
          { assignees: { some: { userId } } },
          { createdById: userId },
        ],
        room: {
          members: {
            some: { userId },
          },
        },
      },
      include: TASK_INCLUDE,
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    });

    return tasks.map(this.formatTask);
  }

  /**
   * Concurrency-safe atomic task claiming.
   * If multiple users attempt to claim an unassigned task simultaneously,
   * PostgreSQL row-level locks and the atomic CAS (assigneeId: null) guarantee
   * that exactly one user succeeds, while all other concurrent attempts fail cleanly.
   */
  static async claimTask(taskId: string, userId: string): Promise<Task> {
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        room: { include: { members: true } },
        ...TASK_INCLUDE,
      },
    });

    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    const isMember = existing.room.members.some((m) => m.userId === userId);
    if (!isMember) {
      throw new ForbiddenError('You are not a member of this room');
    }

    // If already assigned to this user, return as-is
    if (
      existing.assigneeId === userId ||
      existing.assignees.some((a) => a.userId === userId)
    ) {
      return this.formatTask(existing);
    }

    // Fast-fail if already assigned to someone else
    if (
      (existing.assigneeId && existing.assigneeId !== userId) ||
      existing.assignees.length > 0
    ) {
      const firstAssigneeName =
        existing.assignees[0]?.user?.name || existing.assignee?.name || 'another member';
      throw new ConflictError(`This task has already been claimed by ${firstAssigneeName}`);
    }

    // Atomic CAS Update: Only update if assigneeId is still null
    const result = await prisma.task.updateMany({
      where: {
        id: taskId,
        assigneeId: null, // Atomic concurrency guard
      },
      data: {
        assigneeId: userId,
      },
    });

    if (result.count === 0) {
      // Another user won the race condition in the same millisecond
      const current = await prisma.task.findUnique({
        where: { id: taskId },
        include: { assignee: { select: { name: true } } },
      });
      throw new ConflictError(
        `This task was just claimed by ${current?.assignee?.name || 'another study mate'}`
      );
    }

    await prisma.taskAssignee
      .upsert({
        where: { taskId_userId: { taskId, userId } },
        create: { taskId, userId },
        update: {},
      })
      .catch(() => {});

    // Fetch the fully hydrated updated task
    const updated = await prisma.task.findUniqueOrThrow({
      where: { id: taskId },
      include: TASK_INCLUDE,
    });

    const claimingUser = updated.assignee;
    RoomActivityService.broadcastActivity(existing.roomId, {
      userId,
      userName: claimingUser?.name || 'Member',
      action: 'TASK_CLAIMED',
      details: `${claimingUser?.name || 'Member'} claimed task "${updated.title}"`,
    });

    const formatted = this.formatTask(updated);

    if (this.io) {
      this.io.to(`room:${existing.roomId}`).emit(SOCKET_EVENTS.SERVER.TASK_UPDATED, formatted);
    }

    return formatted;
  }

  /**
   * Unassign an assigned task so other members can claim it.
   */
  static async unassignTask(taskId: string, userId: string): Promise<Task> {
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        room: { include: { members: true } },
        assignees: true,
      },
    });

    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    const userMember = existing.room.members.find((m) => m.userId === userId);
    if (!userMember) {
      throw new ForbiddenError('You are not a member of this room');
    }

    const isAssigned =
      existing.assigneeId === userId ||
      existing.assignees.some((a) => a.userId === userId);
    const isPrivileged =
      userMember.role === RoomRole.OWNER ||
      userMember.role === RoomRole.MODERATOR ||
      existing.createdById === userId;

    if (!isAssigned && !isPrivileged) {
      throw new ForbiddenError('Only the assignee, room host, or creator can unassign this task');
    }

    // If a non-privileged assignee unassigns themselves from a multi-assignee task, only remove them
    const remainingAssignees =
      !isPrivileged && existing.assignees.length > 1
        ? existing.assignees.filter((a) => a.userId !== userId)
        : [];

    const updated = await prisma.task.update({
      where: { id: taskId },
      data:
        remainingAssignees.length > 0
          ? {
              assigneeId: remainingAssignees[0].userId,
              assignees: {
                deleteMany: { userId },
              },
            }
          : {
              assigneeId: null,
              assignees: {
                deleteMany: {},
              },
            },
      include: TASK_INCLUDE,
    });

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    RoomActivityService.broadcastActivity(existing.roomId, {
      userId,
      userName: user?.name || 'Member',
      action: 'TASK_UNASSIGNED',
      details: `${user?.name || 'Member'} unassigned task "${updated.title}"`,
    });

    const formatted = this.formatTask(updated);

    if (this.io) {
      this.io.to(`room:${existing.roomId}`).emit(SOCKET_EVENTS.SERVER.TASK_UPDATED, formatted);
    }

    return formatted;
  }
}
