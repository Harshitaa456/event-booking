import { Router, Response } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { AppError } from "../lib/errors";
import { parseBody } from "../lib/validate";
import { authenticate, AuthRequest, requireAdmin } from "../middleware/auth";

const router = Router();

const createBookingSchema = z.object({
  eventId: z.string().trim().min(1, "Event ID is required"),
  quantity: z.number().int().min(1, "Quantity must be at least 1"),
});

const BOOKING_EVENT_SELECT = {
  id: true,
  title: true,
  venue: true,
  category: true,
  date: true,
  price: true,
  availableSeats: true,
} as const;

router.post("/", authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  const input = parseBody(createBookingSchema, req.body, res);
  if (!input) return;

  const userId = req.user!.userId;

  const booking = await prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: input.eventId } });
    if (!event) {
      throw new AppError(404, "Event not found");
    }

    const updated = await tx.event.updateMany({
      where: {
        id: input.eventId,
        availableSeats: { gte: input.quantity },
      },
      data: {
        availableSeats: { decrement: input.quantity },
      },
    });

    if (updated.count === 0) {
      throw new AppError(409, "Not enough available seats");
    }

    const totalAmount = Number((event.price * input.quantity).toFixed(2));

    return tx.booking.create({
      data: {
        userId,
        eventId: input.eventId,
        quantity: input.quantity,
        totalAmount,
        status: "CONFIRMED",
      },
      include: {
        event: { select: BOOKING_EVENT_SELECT },
      },
    });
  });

  res.status(201).json({ booking });
});

router.get("/me", authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  const bookings = await prisma.booking.findMany({
    where: { userId: req.user!.userId },
    include: {
      event: { select: BOOKING_EVENT_SELECT },
    },
    orderBy: { createdAt: "desc" },
  });

  res.status(200).json({ bookings });
});

router.patch(
  "/:id/cancel",
  authenticate,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const bookingId = String(req.params.id);
    const requester = req.user!;

    const booking = await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!existing) {
        throw new AppError(404, "Booking not found");
      }

      if (existing.userId !== requester.userId && requester.role !== "ADMIN") {
        throw new AppError(403, "You are not allowed to cancel this booking");
      }

      if (existing.status === "CANCELLED") {
        throw new AppError(400, "Booking is already cancelled");
      }

      await tx.event.update({
        where: { id: existing.eventId },
        data: {
          availableSeats: { increment: existing.quantity },
        },
      });

      return tx.booking.update({
        where: { id: existing.id },
        data: { status: "CANCELLED" },
        include: {
          event: { select: BOOKING_EVENT_SELECT },
        },
      });
    });

    res.status(200).json({ booking });
  }
);

router.get(
  "/",
  authenticate,
  requireAdmin,
  async (_req: AuthRequest, res: Response): Promise<void> => {
    const bookings = await prisma.booking.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        event: { select: BOOKING_EVENT_SELECT },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ bookings });
  }
);

export default router;
