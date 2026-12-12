import { Router, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "../lib/prisma";
import { signAuthToken } from "../lib/jwt";
import { parseBody } from "../lib/validate";
import { authenticate, AuthRequest } from "../middleware/auth";

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: Date;
}

function toPublicUser(user: PublicUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function buildAuthResponse(user: PublicUser) {
  const publicUser = toPublicUser(user);
  const token = signAuthToken({
    userId: publicUser.id,
    email: publicUser.email,
    role: publicUser.role,
  });
  return { token, user: publicUser };
}

router.post("/register", async (req, res: Response): Promise<void> => {
  const input = parseBody(registerSchema, req.body, res);
  if (!input) return;

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    res.status(409).json({ error: "Email is already registered" });
    return;
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: "USER",
    },
    select: USER_PUBLIC_SELECT,
  });

  res.status(201).json(buildAuthResponse(user));
});

router.post("/login", async (req, res: Response): Promise<void> => {
  const input = parseBody(loginSchema, req.body, res);
  if (!input) return;

  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  res.status(200).json(buildAuthResponse(user));
});

router.get("/me", authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: USER_PUBLIC_SELECT,
  });

  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  res.status(200).json({ user });
});

export default router;
