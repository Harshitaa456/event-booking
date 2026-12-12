import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { AppError } from "./lib/errors";
import authRouter from "./routes/auth";
import eventsRouter from "./routes/events";
import bookingsRouter from "./routes/bookings";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    name: "Event Ticket Booking API",
    status: "ok",
    endpoints: ["/api/health", "/api/auth", "/api/events", "/api/bookings"],
  });
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/events", eventsRouter);
app.use("/api/bookings", bookingsRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Route not found" });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
