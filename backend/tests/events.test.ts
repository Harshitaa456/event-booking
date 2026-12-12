import request from "supertest";
import bcrypt from "bcryptjs";
import app from "../src/app";
import prisma from "../src/lib/prisma";

describe("Events API", () => {
  let adminToken: string;
  let userToken: string;

  async function createAndLoginUser(role: "ADMIN" | "USER", email: string) {
    const password = "Password123!";
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        name: role === "ADMIN" ? "Event Admin" : "Regular User",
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
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    adminToken = await createAndLoginUser("ADMIN", "admin@events.com");
    userToken = await createAndLoginUser("USER", "user@events.com");
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const sampleEvent = {
    title: "Summer Indie Fest",
    description: "An outdoor evening of live indie bands and food trucks.",
    venue: "Central Park Amphitheater",
    category: "Music",
    date: "2027-07-15T19:00:00.000Z",
    price: 49.99,
    totalSeats: 150,
  };

  describe("POST /api/events", () => {
    it("allows an ADMIN to create an event and sets availableSeats equal to totalSeats", async () => {
      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEvent);

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        title: sampleEvent.title,
        description: sampleEvent.description,
        venue: sampleEvent.venue,
        category: sampleEvent.category,
        price: sampleEvent.price,
        totalSeats: 150,
        availableSeats: 150,
      });
      expect(res.body.event.id).toBeDefined();
      expect(new Date(res.body.event.date).toISOString()).toBe(sampleEvent.date);
    });

    it("returns 401 when unauthenticated", async () => {
      const res = await request(app).post("/api/events").send(sampleEvent);
      expect(res.status).toBe(401);
    });

    it("returns 403 when authenticated as non-admin USER", async () => {
      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${userToken}`)
        .send(sampleEvent);

      expect(res.status).toBe(403);
    });

    it("returns 400 for invalid event payload", async () => {
      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "",
          price: -10,
          totalSeats: 0,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    });
  });

  describe("GET /api/events and GET /api/events/:id", () => {
    it("lists events publicly ordered by date ascending", async () => {
      await prisma.event.createMany({
        data: [
          {
            ...sampleEvent,
            title: "Later Tech Summit",
            category: "Tech",
            date: new Date("2027-09-10T10:00:00.000Z"),
            availableSeats: 150,
          },
          {
            ...sampleEvent,
            title: "Earlier Jazz Night",
            category: "Music",
            date: new Date("2027-06-01T20:00:00.000Z"),
            availableSeats: 150,
          },
        ],
      });

      const res = await request(app).get("/api/events");

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events[0].title).toBe("Earlier Jazz Night");
      expect(res.body.events[1].title).toBe("Later Tech Summit");
    });

    it("filters events by search query and category", async () => {
      await prisma.event.createMany({
        data: [
          {
            ...sampleEvent,
            title: "Rock Concert",
            venue: "Madison Arena",
            category: "Music",
            date: new Date("2027-07-01T18:00:00.000Z"),
            availableSeats: 150,
          },
          {
            ...sampleEvent,
            title: "TypeScript Conf",
            venue: "Tech Hub",
            category: "Tech",
            date: new Date("2027-08-01T09:00:00.000Z"),
            availableSeats: 150,
          },
        ],
      });

      const byCategory = await request(app).get("/api/events?category=Tech");
      expect(byCategory.status).toBe(200);
      expect(byCategory.body.events).toHaveLength(1);
      expect(byCategory.body.events[0].title).toBe("TypeScript Conf");

      const bySearch = await request(app).get("/api/events?search=madison");
      expect(bySearch.status).toBe(200);
      expect(bySearch.body.events).toHaveLength(1);
      expect(bySearch.body.events[0].title).toBe("Rock Concert");
    });

    it("returns a single event by id and 404 when not found", async () => {
      const created = await prisma.event.create({
        data: {
          ...sampleEvent,
          date: new Date(sampleEvent.date),
          availableSeats: sampleEvent.totalSeats,
        },
      });

      const foundRes = await request(app).get(`/api/events/${created.id}`);
      expect(foundRes.status).toBe(200);
      expect(foundRes.body.event.id).toBe(created.id);
      expect(foundRes.body.event.title).toBe(sampleEvent.title);

      const missingRes = await request(app).get("/api/events/non-existent-id");
      expect(missingRes.status).toBe(404);
    });
  });

  describe("PATCH /api/events/:id", () => {
    it("allows ADMIN to update event details and adjusts availableSeats proportionally", async () => {
      const created = await prisma.event.create({
        data: {
          ...sampleEvent,
          date: new Date(sampleEvent.date),
          totalSeats: 100,
          availableSeats: 80, // 20 already booked
        },
      });

      const res = await request(app)
        .patch(`/api/events/${created.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "Updated Indie Fest",
          totalSeats: 120,
        });

      expect(res.status).toBe(200);
      expect(res.body.event.title).toBe("Updated Indie Fest");
      expect(res.body.event.totalSeats).toBe(120);
      expect(res.body.event.availableSeats).toBe(100);
    });

    it("returns 400 when reducing totalSeats below already booked seats", async () => {
      const created = await prisma.event.create({
        data: {
          ...sampleEvent,
          date: new Date(sampleEvent.date),
          totalSeats: 100,
          availableSeats: 70, // 30 booked
        },
      });

      const res = await request(app)
        .patch(`/api/events/${created.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 20 });

      expect(res.status).toBe(400);
    });

    it("returns 403 for non-admin USER and 404 for unknown event", async () => {
      const userRes = await request(app)
        .patch("/api/events/some-id")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ title: "Hack" });
      expect(userRes.status).toBe(403);

      const missingRes = await request(app)
        .patch("/api/events/non-existent-id")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ title: "Nope" });
      expect(missingRes.status).toBe(404);
    });
  });

  describe("DELETE /api/events/:id", () => {
    it("allows ADMIN to delete an event and returns 404 afterwards", async () => {
      const created = await prisma.event.create({
        data: {
          ...sampleEvent,
          date: new Date(sampleEvent.date),
          availableSeats: sampleEvent.totalSeats,
        },
      });

      const delRes = await request(app)
        .delete(`/api/events/${created.id}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);

      const getRes = await request(app).get(`/api/events/${created.id}`);
      expect(getRes.status).toBe(404);
    });

    it("returns 403 for non-admin USER and 404 for unknown event", async () => {
      const userRes = await request(app)
        .delete("/api/events/some-id")
        .set("Authorization", `Bearer ${userToken}`);
      expect(userRes.status).toBe(403);

      const missingRes = await request(app)
        .delete("/api/events/non-existent-id")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(missingRes.status).toBe(404);
    });
  });
});
