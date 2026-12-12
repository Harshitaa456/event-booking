import express from "express";
import request from "supertest";
import bcrypt from "bcryptjs";
import app from "../src/app";
import prisma from "../src/lib/prisma";
import { authenticate, requireAdmin } from "../src/middleware/auth";

describe("Auth API & Role Guards", () => {
  const adminGuardApp = express();
  adminGuardApp.get(
    "/api/admin-check",
    authenticate,
    requireAdmin,
    (_req, res) => {
      res.status(200).json({ ok: true });
    }
  );

  beforeEach(async () => {
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("POST /api/auth/register", () => {
    it("registers a new user with USER role and returns a JWT without exposing passwordHash", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Alice Johnson",
        email: "alice@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        name: "Alice Johnson",
        email: "alice@example.com",
        role: "USER",
      });
      expect(res.body.user.id).toBeDefined();
      expect(res.body.user.password).toBeUndefined();
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it("ignores client-supplied ADMIN role during public registration", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Mallory",
        email: "mallory@example.com",
        password: "Password123!",
        role: "ADMIN",
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe("USER");
    });

    it("returns 409 when email is already registered", async () => {
      await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "duplicate@example.com",
        password: "Password123!",
      });

      const res = await request(app).post("/api/auth/register").send({
        name: "Alice Two",
        email: "duplicate@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(409);
      expect(res.body.error).toEqual(expect.any(String));
    });

    it("returns 400 for invalid registration payload", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "",
        email: "not-an-email",
        password: "123",
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    });
  });

  describe("POST /api/auth/login", () => {
    beforeEach(async () => {
      const passwordHash = await bcrypt.hash("Secret123!", 10);
      await prisma.user.create({
        data: {
          name: "Bob Smith",
          email: "bob@example.com",
          passwordHash,
          role: "USER",
        },
      });
    });

    it("logs in a user with valid credentials and returns a JWT", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "bob@example.com",
        password: "Secret123!",
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        name: "Bob Smith",
        email: "bob@example.com",
        role: "USER",
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it("returns 401 for wrong password", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "bob@example.com",
        password: "WrongPassword!",
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toEqual(expect.any(String));
    });

    it("returns 401 for non-existent email", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "nobody@example.com",
        password: "Secret123!",
      });

      expect(res.status).toBe(401);
    });

    it("returns 400 for invalid login input", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "invalid-email",
        password: "",
      });

      expect(res.status).toBe(400);
    });
  });

  describe("JWT & ADMIN Route Guards", () => {
    it("returns 401 on GET /api/auth/me when Authorization header is missing", async () => {
      const res = await request(app).get("/api/auth/me");
      expect(res.status).toBe(401);
    });

    it("returns 401 on GET /api/auth/me when token is invalid", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer invalid.token.here");

      expect(res.status).toBe(401);
    });

    it("returns 200 with authenticated user on GET /api/auth/me", async () => {
      const regRes = await request(app).post("/api/auth/register").send({
        name: "Carol",
        email: "carol@example.com",
        password: "Password123!",
      });

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${regRes.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        name: "Carol",
        email: "carol@example.com",
        role: "USER",
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it("returns 401 on admin route without token", async () => {
      const res = await request(adminGuardApp).get("/api/admin-check");
      expect(res.status).toBe(401);
    });

    it("returns 403 on admin route for a non-admin USER", async () => {
      const regRes = await request(app).post("/api/auth/register").send({
        name: "Regular User",
        email: "user@example.com",
        password: "Password123!",
      });

      const res = await request(adminGuardApp)
        .get("/api/admin-check")
        .set("Authorization", `Bearer ${regRes.body.token}`);

      expect(res.status).toBe(403);
    });

    it("returns 200 on admin route for an ADMIN user", async () => {
      const passwordHash = await bcrypt.hash("AdminPass123!", 10);
      await prisma.user.create({
        data: {
          name: "Admin User",
          email: "admin@example.com",
          passwordHash,
          role: "ADMIN",
        },
      });

      const loginRes = await request(app).post("/api/auth/login").send({
        email: "admin@example.com",
        password: "AdminPass123!",
      });

      const res = await request(adminGuardApp)
        .get("/api/admin-check")
        .set("Authorization", `Bearer ${loginRes.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });
  });
});
