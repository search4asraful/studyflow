import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { createRateLimiter } from '../middleware/rateLimit';
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../shared';

export const authRouter = Router();

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  message: 'Too many authentication attempts. Please try again later.',
});

const passwordChangeLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many password change attempts. Please try again later.',
});

authRouter.post('/register', authLimiter, validateBody(registerSchema), AuthController.register);
authRouter.post('/login', authLimiter, validateBody(loginSchema), AuthController.login);
authRouter.post('/logout', AuthController.logout);
authRouter.get('/me', authenticate, AuthController.getMe);
authRouter.patch('/profile', authenticate, validateBody(updateProfileSchema), AuthController.updateProfile);
authRouter.post('/change-password', authenticate, passwordChangeLimiter, validateBody(changePasswordSchema), AuthController.changePassword);
