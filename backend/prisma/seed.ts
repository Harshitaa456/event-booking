import "dotenv/config";
import bcrypt from "bcryptjs";
import prisma from "../src/lib/prisma";

async function seed() {
  const adminEmail = "admin@eventbook.local";
  const userEmail = "user@eventbook.local";

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        name: "Event Admin",
        email: adminEmail,
        passwordHash: await bcrypt.hash("Admin123!", 10),
        role: "ADMIN",
      },
    });
  }

  const existingUser = await prisma.user.findUnique({ where: { email: userEmail } });
  if (!existingUser) {
    await prisma.user.create({
      data: {
        name: "Demo User",
        email: userEmail,
        passwordHash: await bcrypt.hash("User123!", 10),
        role: "USER",
      },
    });
  }

  const eventCount = await prisma.event.count();
  if (eventCount === 0) {
    await prisma.event.createMany({
      data: [
        {
          title: "Midnight Indie Live",
          description: "An intimate rooftop concert featuring three indie bands under the city lights.",
          venue: "Skyline Rooftop Arena",
          category: "Music",
          date: new Date("2027-05-18T19:30:00.000Z"),
          price: 45,
          totalSeats: 120,
          availableSeats: 120,
        },
        {
          title: "Full-Stack TypeScript Summit",
          description: "Hands-on talks and live coding sessions on TypeScript, APIs, and modern web architecture.",
          venue: "Metro Convention Center",
          category: "Tech",
          date: new Date("2027-06-12T09:00:00.000Z"),
          price: 99,
          totalSeats: 250,
          availableSeats: 250,
        },
        {
          title: "Saturday Night Stand-Up",
          description: "Headlining comedians and rising stars for two hours of non-stop laughs.",
          venue: "Laugh Factory Downtown",
          category: "Comedy",
          date: new Date("2027-07-03T20:00:00.000Z"),
          price: 30,
          totalSeats: 80,
          availableSeats: 80,
        },
        {
          title: "Artisan Coffee & Latte Art Workshop",
          description: "Learn espresso extraction, milk texturing, and pour techniques with master baristas.",
          venue: "Roastery Studio 4",
          category: "Workshop",
          date: new Date("2027-07-24T11:00:00.000Z"),
          price: 35,
          totalSeats: 24,
          availableSeats: 24,
        },
      ],
    });
  }

  console.log("Seed completed.");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
