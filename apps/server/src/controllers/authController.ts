import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthService } from '../services/authService';
import { env } from '../config/env';

const isSecureCookie = !env.IS_LOCAL_DEV;
const sameSitePolicy: 'lax' | 'strict' | 'none' =
  env.COOKIE_SAME_SITE === 'none' && isSecureCookie ? 'none' : env.COOKIE_SAME_SITE === 'none' ? 'lax' : env.COOKIE_SAME_SITE;

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: isSecureCookie,
  sameSite: sameSitePolicy,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export class AuthController {
  static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const { user, token } = await AuthService.register(req.body);
      res.cookie('access_token', token, COOKIE_OPTIONS);
      res.status(201).json({
        success: true,
        data: { user, token },
      });
    } catch (error) {
      next(error);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { user, token } = await AuthService.login(req.body);
      res.cookie('access_token', token, COOKIE_OPTIONS);
      res.status(200).json({
        success: true,
        data: { user, token },
      });
    } catch (error) {
      next(error);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      let token = req.cookies?.access_token;
      if (!token && req.headers.authorization?.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
      }

      if (token) {
        try {
          const decoded = jwt.verify(token, env.JWT_SECRET, {
            algorithms: ['HS256'],
          }) as Partial<{ userId: string }>;
          if (typeof decoded.userId === 'string' && decoded.userId) {
            await AuthService.revokeTokens(decoded.userId);
          }
        } catch {
          // Ignore invalid/expired tokens on logout so cookies are still cleared
        }
      }

      res.clearCookie('access_token', {
        httpOnly: true,
        secure: isSecureCookie,
        sameSite: sameSitePolicy,
      });
      res.status(200).json({
        success: true,
        message: 'Logged out successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { user, profile } = await AuthService.getProfile(userId);
      res.status(200).json({
        success: true,
        data: { user, profile },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { user, profile } = await AuthService.updateProfile(userId, req.body);
      res.status(200).json({
        success: true,
        data: { user, profile },
      });
    } catch (error) {
      next(error);
    }
  }

  static async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      await AuthService.changePassword(userId, req.body);
      res.status(200).json({
        success: true,
        message: 'Password changed successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}
