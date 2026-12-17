import crypto from 'crypto';
import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { parseCookie } from 'cookie';
import { env } from '../config/env';
import { corsOriginValidator, isAllowedOrigin } from '../config/cors';
import { prisma } from '../config/prisma';
import { TimerService } from '../services/timerService';
import { TaskService } from '../services/taskService';
import { RoomService } from '../services/roomService';
import { AuthService } from '../services/authService';
import { RoomActivityService } from '../services/activityMemory';
import {
  SOCKET_EVENTS,
  SafeUser,
  createTaskSchema,
  updateTaskSchema,
  timerSkipPayloadSchema,
  updateMemberRoleSchema,
  roomChatPayloadSchema,
} from '../shared';

interface SocketRateBucket {
  count: number;
  resetAt: number;
}

interface AuthenticatedSocket extends Socket {
  data: {
    user: SafeUser;
    joinedRooms: Set<string>;
    joiningRooms: Set<string>;
    rateBuckets: Map<string, SocketRateBucket>;
  };
}

function checkSocketRateLimit(
  socket: AuthenticatedSocket,
  eventKey: string,
  max: number,
  windowMs: number
): boolean {
  const now = Date.now();
  let bucket = socket.data.rateBuckets.get(eventKey);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 1, resetAt: now + windowMs };
    socket.data.rateBuckets.set(eventKey, bucket);
    return true;
  }
  bucket.count += 1;
  return bucket.count <= max;
}

export function setupSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOriginValidator,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (origin) {
        return callback(null, isAllowedOrigin(origin));
      }
      // Reject cookie-authenticated browser WebSocket upgrades that omit Origin
      if (req.headers.cookie) {
        const parsedCookies = parseCookie(req.headers.cookie);
        if (parsedCookies.access_token) {
          return callback('Origin header required for cookie-authenticated WebSocket', false);
        }
      }
      return callback(null, true);
    },
    maxHttpBufferSize: 1e5, // 100 KB max message size
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  // Attach Socket.IO instance to services
  TimerService.setSocketServer(io);
  TaskService.setSocketServer(io);
  RoomActivityService.setSocketServer(io);
  RoomService.setSocketServer(io);
  AuthService.setSocketServer(io);

  // Authentication Middleware
  io.use(async (socket: Socket, next) => {
    try {
      let token: string | undefined = socket.handshake.auth?.token;

      if (!token && socket.handshake.headers.cookie) {
        const parsedCookies = parseCookie(socket.handshake.headers.cookie);
        token = parsedCookies.access_token;
      }

      if (!token && socket.handshake.headers.authorization?.startsWith('Bearer ')) {
        token = socket.handshake.headers.authorization.split(' ')[1];
      }

      if (!token) {
        return next(new Error('Authentication error: Token required'));
      }

      const decoded = jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
      }) as Partial<{ userId: string; email: string; tokenVersion: number }>;

      if (typeof decoded.userId !== 'string' || !decoded.userId) {
        return next(new Error('Authentication error: Invalid token'));
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: {
          id: true,
          email: true,
          name: true,
          avatarUrl: true,
          bio: true,
          tokenVersion: true,
          createdAt: true,
        },
      });

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      if (typeof decoded.tokenVersion !== 'number' || decoded.tokenVersion !== user.tokenVersion) {
        return next(new Error('Authentication error: Token revoked'));
      }

      socket.data.user = {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        bio: user.bio,
        createdAt: user.createdAt.toISOString(),
      };
      socket.data.joinedRooms = new Set<string>();
      socket.data.joiningRooms = new Set<string>();
      socket.data.rateBuckets = new Map<string, SocketRateBucket>();

      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (rawSocket: Socket) => {
    const socket = rawSocket as AuthenticatedSocket;
    const user = socket.data.user;

    // General per-socket rate limiter for all events except lightweight latency pings
    socket.use((packet, next) => {
      const eventName = packet[0];
      if (eventName === 'studyflow:ping') return next();
      if (!checkSocketRateLimit(socket, 'global', 60, 10_000)) {
        return next(new Error('Rate limit exceeded. Please slow down.'));
      }
      return next();
    });

    // Join room
    socket.on(SOCKET_EVENTS.CLIENT.ROOM_JOIN, async (data: { roomId: string }, callback) => {
      const { roomId } = data || {};
      if (!roomId || typeof roomId !== 'string') return;
      if (!checkSocketRateLimit(socket, 'room:join', 20, 10_000)) {
        if (typeof callback === 'function') {
          callback({ success: false, error: 'Too many join requests. Please slow down.' });
        }
        return;
      }

      // Prevent concurrent duplicate joins on the same socket
      if (socket.data.joiningRooms.has(roomId)) {
        if (typeof callback === 'function') {
          callback({ success: true, deduplicated: true });
        }
        return;
      }
      socket.data.joiningRooms.add(roomId);

      try {
        // Verify or auto-join member (always resolve to canonical room ID)
        const roomDetails = await RoomService.getRoomDetails(roomId, user.id, true);
        const resolvedRoomId = roomDetails.room.id;
        const isAlreadyJoined = socket.data.joinedRooms.has(resolvedRoomId);

        socket.join(`room:${resolvedRoomId}`);
        socket.data.joinedRooms.add(resolvedRoomId);

        TimerService.registerParticipant(resolvedRoomId, user.id);

        // Update lastActiveAt
        await prisma.roomMember.updateMany({
          where: { roomId: resolvedRoomId, userId: user.id },
          data: { lastActiveAt: new Date() },
        });

        // Only broadcast if the user was not already in this room on this socket connection
        if (!isAlreadyJoined) {
          socket.to(`room:${resolvedRoomId}`).emit(SOCKET_EVENTS.SERVER.ROOM_PARTICIPANT_JOINED, {
            user: { ...user, email: '' },
            roomId: resolvedRoomId,
            timestamp: new Date().toISOString(),
          });

          // Broadcast live ephemeral participant join activity
          RoomActivityService.broadcastActivity(resolvedRoomId, {
            userId: user.id,
            userName: user.name,
            action: 'MEMBER_JOINED',
            details: `${user.name} joined the room`,
          });
        }

        // Send full authoritative room state back to the joiner
        if (typeof callback === 'function') {
          callback({ success: true, data: roomDetails });
        } else {
          socket.emit(SOCKET_EVENTS.SERVER.ROOM_STATE, roomDetails);
        }
      } catch (error: any) {
        socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, {
          message: error.message || 'Failed to join room',
        });
        if (typeof callback === 'function') {
          callback({ success: false, error: error.message });
        }
      } finally {
        socket.data.joiningRooms.delete(roomId);
      }
    });

    // Leave room
    socket.on(SOCKET_EVENTS.CLIENT.ROOM_LEAVE, async (data: { roomId: string }) => {
      try {
        const { roomId } = data || {};
        if (!roomId || typeof roomId !== 'string') return;

        const room = await RoomService.findRoomByIdOrCode(roomId);
        const targetRoomId = room ? room.id : roomId;

        const wasJoined =
          socket.data.joinedRooms.has(targetRoomId) || socket.data.joinedRooms.has(roomId);

        socket.leave(`room:${roomId}`);
        socket.leave(`room:${targetRoomId}`);
        socket.data.joinedRooms.delete(roomId);
        socket.data.joinedRooms.delete(targetRoomId);

        // Only broadcast/unregister/clear if this socket was actually joined to the room
        if (!wasJoined) {
          return;
        }

        TimerService.unregisterParticipant(targetRoomId, user.id);

        socket.to(`room:${targetRoomId}`).emit(SOCKET_EVENTS.SERVER.ROOM_PARTICIPANT_LEFT, {
          userId: user.id,
          userName: user.name,
          roomId: targetRoomId,
        });

        // Broadcast live ephemeral participant offline activity
        RoomActivityService.broadcastActivity(targetRoomId, {
          userId: user.id,
          userName: user.name,
          action: 'MEMBER_OFFLINE',
          details: `${user.name} went offline`,
        });

        if (TimerService.getActiveParticipants(targetRoomId).length === 0) {
          RoomActivityService.clearRoom(targetRoomId);
        }
      } catch {
        // Silently handled without console exposure
      }
    });

    // Timer controls
    socket.on(SOCKET_EVENTS.CLIENT.TIMER_START, async (data: { roomId: string }, callback) => {
      try {
        if (!data || typeof data.roomId !== 'string' || !data.roomId) {
          throw new Error('Valid roomId is required');
        }
        const state = await TimerService.startTimer(data.roomId, user.id);
        if (typeof callback === 'function') callback({ success: true, data: state });
      } catch (err: any) {
        socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message: err.message });
        if (typeof callback === 'function') callback({ success: false, error: err.message });
      }
    });

    socket.on(SOCKET_EVENTS.CLIENT.TIMER_PAUSE, async (data: { roomId: string }, callback) => {
      try {
        if (!data || typeof data.roomId !== 'string' || !data.roomId) {
          throw new Error('Valid roomId is required');
        }
        const state = await TimerService.pauseTimer(data.roomId, user.id);
        if (typeof callback === 'function') callback({ success: true, data: state });
      } catch (err: any) {
        socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message: err.message });
        if (typeof callback === 'function') callback({ success: false, error: err.message });
      }
    });

    socket.on(SOCKET_EVENTS.CLIENT.TIMER_RESUME, async (data: { roomId: string }, callback) => {
      try {
        if (!data || typeof data.roomId !== 'string' || !data.roomId) {
          throw new Error('Valid roomId is required');
        }
        const state = await TimerService.resumeTimer(data.roomId, user.id);
        if (typeof callback === 'function') callback({ success: true, data: state });
      } catch (err: any) {
        socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message: err.message });
        if (typeof callback === 'function') callback({ success: false, error: err.message });
      }
    });

    socket.on(
      SOCKET_EVENTS.CLIENT.TIMER_SKIP,
      async (data: { roomId: string; targetPhase?: any }, callback) => {
        try {
          const parsed = timerSkipPayloadSchema.parse(data);
          const state = await TimerService.skipPhase(parsed.roomId, user.id, parsed.targetPhase);
          if (typeof callback === 'function') callback({ success: true, data: state });
        } catch (err: any) {
          const message = err?.issues ? 'Invalid timer skip payload' : err.message;
          socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message });
          if (typeof callback === 'function') callback({ success: false, error: message });
        }
      }
    );

    // Collaborative Task events
    socket.on(SOCKET_EVENTS.CLIENT.TASK_CREATE, async (data: any, callback) => {
      try {
        const parsed = createTaskSchema.parse(data);
        const task = await TaskService.createTask(user.id, parsed);
        if (typeof callback === 'function') callback({ success: true, data: task });
      } catch (err: any) {
        const message = err?.issues ? 'Invalid task payload' : err.message;
        socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message });
        if (typeof callback === 'function') callback({ success: false, error: message });
      }
    });

    socket.on(
      SOCKET_EVENTS.CLIENT.TASK_UPDATE,
      async (data: { taskId: string; updates: any }, callback) => {
        try {
          if (!data || typeof data.taskId !== 'string' || !data.taskId) {
            throw new Error('Valid taskId is required');
          }
          const parsedUpdates = updateTaskSchema.parse(data.updates);
          const task = await TaskService.updateTask(data.taskId, user.id, parsedUpdates);
          if (typeof callback === 'function') callback({ success: true, data: task });
        } catch (err: any) {
          const message = err?.issues ? 'Invalid task update payload' : err.message;
          socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message });
          if (typeof callback === 'function') callback({ success: false, error: message });
        }
      }
    );

    socket.on(SOCKET_EVENTS.CLIENT.TASK_DELETE, async (data: { taskId: string }, callback) => {
      try {
        if (!data || typeof data.taskId !== 'string' || !data.taskId) {
          throw new Error('Valid taskId is required');
        }
        await TaskService.deleteTask(data.taskId, user.id);
        if (typeof callback === 'function') callback({ success: true });
      } catch (err: any) {
        socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message: err.message });
        if (typeof callback === 'function') callback({ success: false, error: err.message });
      }
    });

    socket.on(SOCKET_EVENTS.CLIENT.TASK_CLAIM, async (data: { taskId: string }, callback) => {
      try {
        if (!data || typeof data.taskId !== 'string' || !data.taskId) {
          throw new Error('Valid taskId is required');
        }
        const task = await TaskService.claimTask(data.taskId, user.id);
        if (typeof callback === 'function') callback({ success: true, data: task });
      } catch (err: any) {
        if (typeof callback === 'function') {
          callback({ success: false, error: err.message });
        } else {
          socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message: err.message });
        }
      }
    });

    socket.on(SOCKET_EVENTS.CLIENT.TASK_UNASSIGN, async (data: { taskId: string }, callback) => {
      try {
        if (!data || typeof data.taskId !== 'string' || !data.taskId) {
          throw new Error('Valid taskId is required');
        }
        const task = await TaskService.unassignTask(data.taskId, user.id);
        if (typeof callback === 'function') callback({ success: true, data: task });
      } catch (err: any) {
        if (typeof callback === 'function') {
          callback({ success: false, error: err.message });
        } else {
          socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message: err.message });
        }
      }
    });

    // Member role update (promote / demote / transfer host)
    socket.on(
      SOCKET_EVENTS.CLIENT.MEMBER_ROLE_UPDATE,
      async (data: { roomId: string; targetUserId: string; newRole: any }, callback) => {
        try {
          if (!data || typeof data.roomId !== 'string' || typeof data.targetUserId !== 'string') {
            throw new Error('Room ID, target user ID, and new role are required');
          }
          const { role: newRole } = updateMemberRoleSchema.parse({ role: data.newRole });

          const room = await RoomService.findRoomByIdOrCode(data.roomId);
          const resolvedRoomId = room ? room.id : data.roomId;

          const result = await RoomService.updateMemberRole(resolvedRoomId, data.targetUserId, newRole, user.id);

          const targetUser = await prisma.user.findUnique({
            where: { id: data.targetUserId },
            select: { name: true },
          });
          const targetName = targetUser?.name || 'Member';

          const roleLabels: Record<string, string> = {
            OWNER: 'Room Host',
            MODERATOR: 'Moderator',
            MEMBER: 'Study Mate',
          };
          const newLabel = roleLabels[newRole] || newRole;

          // Broadcast to all participants in this room (canonical room ID)
          io.to(`room:${resolvedRoomId}`).emit(SOCKET_EVENTS.SERVER.MEMBER_ROLE_UPDATED, {
            roomId: resolvedRoomId,
            targetUserId: data.targetUserId,
            newRole,
            previousRole: result.previousRole,
            newOwnerId: result.newOwnerId,
            updatedByUserId: user.id,
          });

          // Activity announcement
          const actionText =
            newRole === 'OWNER'
              ? `${user.name} transferred Room Host to ${targetName}`
              : result.previousRole === 'MEMBER' && newRole === 'MODERATOR'
              ? `${user.name} promoted ${targetName} to Moderator`
              : result.previousRole === 'MODERATOR' && newRole === 'MEMBER'
              ? `${user.name} demoted ${targetName} to Study Mate`
              : `${user.name} updated ${targetName}'s role to ${newLabel}`;

          RoomActivityService.broadcastActivity(resolvedRoomId, {
            userId: user.id,
            userName: user.name,
            action: 'MEMBER_ROLE_UPDATED',
            details: actionText,
          });

          if (typeof callback === 'function') callback({ success: true, data: result });
        } catch (err: any) {
          const message = err?.issues ? 'Invalid role update payload' : err.message;
          socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, { message });
          if (typeof callback === 'function') callback({ success: false, error: message });
        }
      }
    );

    // Participant heartbeat
    socket.on(SOCKET_EVENTS.CLIENT.PARTICIPANT_HEARTBEAT, async (data: { roomId: string }) => {
      if (data?.roomId && typeof data.roomId === 'string' && socket.data.joinedRooms.has(data.roomId)) {
        if (!checkSocketRateLimit(socket, 'heartbeat', 10, 10_000)) return;
        try {
          const membership = await prisma.roomMember.findUnique({
            where: { roomId_userId: { roomId: data.roomId, userId: user.id } },
            select: { id: true },
          });
          if (!membership) {
            socket.leave(`room:${data.roomId}`);
            socket.data.joinedRooms.delete(data.roomId);
            TimerService.unregisterParticipant(data.roomId, user.id);
            return;
          }
          TimerService.registerParticipant(data.roomId, user.id);
          await prisma.roomMember.updateMany({
            where: { roomId: data.roomId, userId: user.id },
            data: { lastActiveAt: new Date() },
          });
        } catch {
          // Silently ignore transient heartbeat errors
        }
      }
    });

    // Room real-time activity/chat (handled entirely in-memory via socket, zero database writes)
    socket.on(SOCKET_EVENTS.CLIENT.ROOM_CHAT, async (data: { roomId: string; message: string; recipientId?: string }) => {
      try {
        if (!checkSocketRateLimit(socket, 'room:chat', 20, 10_000)) {
          socket.emit(SOCKET_EVENTS.SERVER.ROOM_ERROR, {
            message: 'You are sending messages too quickly. Please slow down.',
          });
          return;
        }

        const parsed = roomChatPayloadSchema.safeParse(data);
        if (!parsed.success) return;

        const { roomId: rawRoomId, message, recipientId } = parsed.data;
        const room = await RoomService.findRoomByIdOrCode(rawRoomId);
        if (!room) return;
        const roomId = room.id;

        if (!socket.data.joinedRooms.has(roomId)) {
          return;
        }

        // Re-verify active room membership in DB so kicked/left users cannot keep chatting
        const membership = await prisma.roomMember.findUnique({
          where: { roomId_userId: { roomId, userId: user.id } },
          select: { id: true },
        });
        if (!membership) {
          socket.leave(`room:${roomId}`);
          socket.data.joinedRooms.delete(roomId);
          TimerService.unregisterParticipant(roomId, user.id);
          return;
        }

        if (recipientId) {
          // Direct private message between two meeting participants
          const directActivity = {
            id: `dm_${crypto.randomUUID()}`,
            roomId,
            userId: user.id,
            userName: user.name,
            action: 'DIRECT_CHAT',
            details: message,
            recipientId,
            createdAt: new Date().toISOString(),
          };

          const activeSockets = await io.in(`room:${roomId}`).fetchSockets();
          for (const s of activeSockets) {
            const clientSock = s as unknown as AuthenticatedSocket;
            if (clientSock.data?.user?.id === recipientId || clientSock.data?.user?.id === user.id) {
              clientSock.emit(SOCKET_EVENTS.SERVER.ROOM_ACTIVITY, directActivity);
            }
          }
        } else {
          // Broadcast group chat message to active room participants
          RoomActivityService.broadcastActivity(roomId, {
            userId: user.id,
            userName: user.name,
            action: 'CHAT_MESSAGE',
            details: message,
          });
        }
      } catch {
        // Silently ignore malformed chat events
      }
    });

    // Real-time latency measurement ping
    socket.on('studyflow:ping', (callback) => {
      if (typeof callback === 'function') {
        callback({ ok: true, timestamp: Date.now() });
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      for (const roomId of socket.data.joinedRooms) {
        TimerService.unregisterParticipant(roomId, user.id);
        socket.to(`room:${roomId}`).emit(SOCKET_EVENTS.SERVER.ROOM_PARTICIPANT_LEFT, {
          userId: user.id,
          userName: user.name,
          roomId,
        });

        // Broadcast live ephemeral participant offline activity
        RoomActivityService.broadcastActivity(roomId, {
          userId: user.id,
          userName: user.name,
          action: 'MEMBER_OFFLINE',
          details: `${user.name} went offline`,
        });

        if (TimerService.getActiveParticipants(roomId).length === 0) {
          RoomActivityService.clearRoom(roomId);
        }
      }
    });
  });

  return io;
}
