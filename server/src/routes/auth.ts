import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from 'shared';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { authenticate, currentUserId, signToken } from '../middleware/auth.js';
import { asyncHandler, conflict, unauthorized } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { toUserDTO } from '../services/snapshot.js';

const BCRYPT_ROUNDS = 10;

/** Membatasi percobaan login dan register. */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.isTest ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Terlalu banyak percobaan. Silakan coba lagi beberapa saat lagi.',
      details: {},
    },
  },
});

export const authRouter = Router();

authRouter.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body as RegisterInput;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw conflict('EMAIL_TAKEN', 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await prisma.user.create({
      data: { name, email, passwordHash },
    });

    res.status(201).json({
      token: signToken({ id: user.id, email: user.email, name: user.name }),
      user: toUserDTO(user),
    });
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as LoginInput;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw unauthorized('Email atau password salah.');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw unauthorized('Email atau password salah.');
    }

    res.json({
      token: signToken({ id: user.id, email: user.email, name: user.name }),
      user: toUserDTO(user),
    });
  }),
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (_req, res) => {
    const userId = currentUserId(res);
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw unauthorized('Akun tidak ditemukan. Silakan masuk kembali.');
    res.json({ user: toUserDTO(user) });
  }),
);
