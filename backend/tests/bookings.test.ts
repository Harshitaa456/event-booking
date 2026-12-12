import request from "supertest";
import bcrypt from "bcryptjs";
import app from "../src/app";
import prisma from "../src/lib/prisma";

describe("Bookings API", () => {
  let adminToken: string;
  let userToken: string;
  let otherUserToken: string;
  let eventId: string;

  async function createAndLoginUser(role: "ADMIN" | "USER", email: string, name: string) {
    const password = "Password123!";
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role,
      },
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email, password });

    return res.body.token as string;
  }

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    adminToken = await createAndLoginUser("ADMIN", "admin@bookings.com", "Booking Admin");
    userToken = await createAndLoginUser("USER", "alice@bookings.com", "Alice");
    otherUserToken = await createAndLoginUser("USER", "bob@bookings.com", "Bob");

    const event = await prisma.event.create({
      data: {
        title: "Neon Synth Night",
        description: "Live electronic showcase",
        venue: "Skyline Hall",
        category: "Music",
        date: new Date("2027-10-20T20:00:00.000Z"),
        price: 25.5,
        totalSeats: 5,
        availableSeats: 5,
      },
    });
    eventId = event.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("POST /api/bookings", () => {
    it("creates a confirmed booking, computes totalAmount, and decrements availableSeats atomically", async () => {
      const res = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 2 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        eventId,
        quantity: 2,
        totalAmount: 51,
        status: "CONFIRMED",
      });
      expect(res.body.booking.id).toBeDefined();

      const updatedEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(updatedEvent?.availableSeats).toBe(3);
    });

    it("returns 409 and does not decrement seats when requested quantity exceeds availableSeats", async () => {
      const res = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 6 });

      expect(res.status).toBe(409);
      expect(res.body.error).toEqual(expect.any(String));

      const unchangedEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(unchangedEvent?.availableSeats).toBe(5);
    });

    it("prevents overbooking under concurrent booking requests", async () => {
      const [res1, res2] = await Promise.all([
        request(app)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${userToken}`)
          .send({ eventId, quantity: 3 }),
        request(app)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${otherUserToken}`)
          .send({ eventId, quantity: 3 }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([201, 409]);

      const updatedEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(updatedEvent?.availableSeats).toBe(2);
    });

    it("returns 401 when unauthenticated, 400 on invalid input, and 404 for unknown event", async () => {
      const unauth = await request(app)
        .post("/api/bookings")
        .send({ eventId, quantity: 1 });
      expect(unauth.status).toBe(401);

      const invalid = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 0 });
      expect(invalid.status).toBe(400);

      const missing = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId: "non-existent-event", quantity: 1 });
      expect(missing.status).toBe(404);
    });
  });

  describe("GET /api/bookings/me", () => {
    it("returns only the authenticated user's bookings with event details", async () => {
      await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 2 });

      await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${otherUserToken}`)
        .send({ eventId, quantity: 1 });

      const res = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].quantity).toBe(2);
      expect(res.body.bookings[0].event.title).toBe("Neon Synth Night");
    });

    it("returns 401 when unauthenticated", async () => {
      const res = await request(app).get("/api/bookings/me");
      expect(res.status).toBe(401);
    });
  });

  describe("PATCH /api/bookings/:id/cancel", () => {
    it("cancels the owner's booking and restores availableSeats", async () => {
      const createRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 3 });

      const bookingId = createRes.body.booking.id as string;

      const cancelRes = await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${userToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking.status).toBe("CANCELLED");

      const updatedEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(updatedEvent?.availableSeats).toBe(5);
    });

    it("returns 400 when cancelling an already cancelled booking", async () => {
      const createRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 2 });
      const bookingId = createRes.body.booking.id as string;

      await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${userToken}`);

      const secondCancel = await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${userToken}`);

      expect(secondCancel.status).toBe(400);

      const updatedEvent = await prisma.event.findUnique({ where: { id: eventId } });
      expect(updatedEvent?.availableSeats).toBe(5);
    });

    it("forbids cancelling another user's booking unless ADMIN, and returns 404 for unknown booking", async () => {
      const createRes = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 1 });
      const bookingId = createRes.body.booking.id as string;

      const otherCancel = await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${otherUserToken}`);
      expect(otherCancel.status).toBe(403);

      const missingCancel = await request(app)
        .patch("/api/bookings/non-existent-id/cancel")
        .set("Authorization", `Bearer ${userToken}`);
      expect(missingCancel.status).toBe(404);
    });
  });

  describe("GET /api/bookings (Admin)", () => {
    it("allows ADMIN to view all bookings and returns 403 for non-admin USER", async () => {
      await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ eventId, quantity: 1 });

      await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${otherUserToken}`)
        .send({ eventId, quantity: 2 });

      const userRes = await request(app)
        .get("/api/bookings")
        .set("Authorization", `Bearer ${userToken}`);
      expect(userRes.status).toBe(403);

      const adminRes = await request(app)
        .get("/api/bookings")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.bookings).toHaveLength(2);
      expect(adminRes.body.bookings[0].user).toHaveProperty("email");
      expect(adminRes.body.bookings[0].user).not.toHaveProperty("passwordHash");
    });
  });
});
