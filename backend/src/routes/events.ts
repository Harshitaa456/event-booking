import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { parseBody } from "../lib/validate";
import { authenticate, requireAdmin } from "../middleware/auth";

const router = Router();

const createEventSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().min(1, "Description is required"),
  venue: z.string().trim().min(1, "Venue is required"),
  category: z.string().trim().min(1, "Category is required"),
  date: z.coerce.date({ message: "Valid event date is required" }),
  price: z.number().min(0, "Price must be non-negative"),
  totalSeats: z.number().int().min(1, "Total seats must be at least 1"),
});

const updateEventSchema = createEventSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

async function findEventOrRespond(id: string, res: Response) {
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return null;
  }
  return event;
}

function computeNextAvailableSeats(
  existingTotal: number,
  existingAvailable: number,
  nextTotal: number | undefined
): { ok: true; availableSeats: number } | { ok: false; message: string } {
  if (nextTotal === undefined) {
    return { ok: true, availableSeats: existingAvailable };
  }

  const bookedSeats = existingTotal - existingAvailable;
  if (nextTotal < bookedSeats) {
    return {
      ok: false,
      message: `Total seats cannot be less than already booked seats (${bookedSeats})`,
    };
  }

  return { ok: true, availableSeats: nextTotal - bookedSeats };
}

router.get("/", async (req: Request, res: Response): Promise<void> => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";

  const events = await prisma.event.findMany({
    where: {
      ...(category ? { category } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search } },
              { description: { contains: search } },
              { venue: { contains: search } },
            ],
          }
        : {}),
    },
    orderBy: { date: "asc" },
  });

  res.status(200).json({ events });
});

router.get("/:id", async (req: Request, res: Response): Promise<void> => {
  const event = await findEventOrRespond(String(req.params.id), res);
  if (!event) return;

  res.status(200).json({ event });
});

router.post(
  "/",
  authenticate,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(createEventSchema, req.body, res);
    if (!input) return;

    const event = await prisma.event.create({
      data: {
        ...input,
        availableSeats: input.totalSeats,
      },
    });

    res.status(201).json({ event });
  }
);

router.patch(
  "/:id",
  authenticate,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(updateEventSchema, req.body, res);
    if (!input) return;

    const existing = await findEventOrRespond(String(req.params.id), res);
    if (!existing) return;

    const seatCheck = computeNextAvailableSeats(
      existing.totalSeats,
      existing.availableSeats,
      input.totalSeats
    );
    if (!seatCheck.ok) {
      res.status(400).json({ error: seatCheck.message });
      return;
    }

    const event = await prisma.event.update({
      where: { id: existing.id },
      data: {
        ...input,
        availableSeats: seatCheck.availableSeats,
      },
    });

    res.status(200).json({ event });
  }
);

router.delete(
  "/:id",
  authenticate,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const existing = await findEventOrRespond(String(req.params.id), res);
    if (!existing) return;

    await prisma.event.delete({ where: { id: existing.id } });
    res.status(200).json({ message: "Event deleted" });
  }
);

export default router;
