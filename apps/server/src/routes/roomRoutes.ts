import { Router } from 'express';
import { RoomController } from '../controllers/roomController';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { createRateLimiter } from '../middleware/rateLimit';
import {
  createRoomSchema,
  updateRoomSchema,
  joinRoomSchema,
  updateMemberRoleSchema,
  skipTimerBodySchema,
} from '../shared';

export const roomRouter = Router();

const joinRoomLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyPrefix: 'room-join',
  message: 'Too many room join attempts. Please try again later.',
});

roomRouter.use(authenticate);

roomRouter.get('/', RoomController.getRooms);
roomRouter.post('/', validateBody(createRoomSchema), RoomController.createRoom);
roomRouter.post('/join', joinRoomLimiter, validateBody(joinRoomSchema), RoomController.joinRoom);
roomRouter.post('/:id/join', joinRoomLimiter, RoomController.joinPublicRoom);
roomRouter.get('/:id', RoomController.getRoomDetails);
roomRouter.patch('/:id', validateBody(updateRoomSchema), RoomController.updateRoom);
roomRouter.delete('/:id', RoomController.deleteRoom);
roomRouter.post('/:id/leave', RoomController.leaveRoom);
roomRouter.patch('/:id/members/:userId/role', validateBody(updateMemberRoleSchema), RoomController.updateMemberRole);

// REST Fallback for Timer Controls & State
roomRouter.get('/:id/timer', RoomController.getTimerState);
roomRouter.post('/:id/timer/start', RoomController.startTimer);
roomRouter.post('/:id/timer/pause', RoomController.pauseTimer);
roomRouter.post('/:id/timer/resume', RoomController.resumeTimer);
roomRouter.post('/:id/timer/skip', validateBody(skipTimerBodySchema), RoomController.skipPhase);
