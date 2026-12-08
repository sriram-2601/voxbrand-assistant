import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { HttpError } from "../vox/errors";
import { budgetPolicy, pricing, type BudgetReservation } from "./budget";

// Pin the priced model. Changing it requires reviewing the reservation policy.
export const liveModel = process.env.GEMINI_LIVE_MODEL || "gemini-2.0-flash-exp";
const schema = new mongoose.Schema({
  _id: String, origin: String, budgetId: String, reservationId: String,
  expectedModel: String, reservationCents: Number, priceVersion: String, expiresAt: Date,
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const Ticket = mongoose.models.JarvisLiveTicket ?? mongoose.model("JarvisLiveTicket", schema);
const hash = (ticket: string) => createHash("sha256").update(ticket).digest("hex");

const memTickets = new Map<string, {
  origin: string; budgetId: string; reservationId: string;
  expectedModel: string; reservationCents: number; priceVersion: string; expiresAt: Date;
}>();

export async function createToken(origin: string, reservation: BudgetReservation) {
  if (!process.env.GEMINI_API_KEY) throw new HttpError(503, "Gemini Live is not configured.");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 60000);
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    await Ticket.create({
      _id: hash(token), origin, budgetId: reservation.budgetId, reservationId: reservation.id,
      expectedModel: reservation.expectedModel, reservationCents: reservation.reservationCents,
      priceVersion: reservation.priceVersion, expiresAt,
    });
  } else {
    try {
      const { pool } = await import("@workspace/db");
      await pool.query("DELETE FROM jarvis_live_tickets WHERE expires_at < now()");
      await pool.query(
        "INSERT INTO jarvis_live_tickets (id,origin,budget_id,reservation_id,expires_at) VALUES ($1,$2,$3,$4,$5)",
        [hash(token), origin, reservation.budgetId, reservation.id, expiresAt],
      );
    } catch {
      memTickets.set(hash(token), {
        origin, budgetId: reservation.budgetId, reservationId: reservation.id,
        expectedModel: reservation.expectedModel, reservationCents: reservation.reservationCents,
        priceVersion: reservation.priceVersion, expiresAt,
      });
    }
  }
  // This is an application capability, not a Google token or provider key.
  return { token, model: liveModel, expiresAt: expiresAt.toISOString() };
}

export async function consumeTicket(token: string, origin: string): Promise<BudgetReservation | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const mem = memTickets.get(hash(token));
  if (mem) {
    memTickets.delete(hash(token));
    if (mem.origin === origin && mem.expiresAt > new Date()) {
      return {
        id: mem.reservationId, budgetId: mem.budgetId, operation: "live", provider: "google",
        expectedModel: mem.expectedModel || pricing.google.model,
        reservationCents: mem.reservationCents || budgetPolicy.live.cents,
        priceVersion: mem.priceVersion || pricing.version,
      };
    }
    return null;
  }
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    const ticket = await Ticket.findOneAndDelete({ _id: hash(token), origin, expiresAt: { $gt: new Date() } }).lean() as {
      budgetId?: string; reservationId?: string; expectedModel?: string; reservationCents?: number; priceVersion?: string;
    } | null;
    if (!ticket?.budgetId || !ticket.reservationId) return null;
    return {
      id: ticket.reservationId, budgetId: ticket.budgetId, operation: "live", provider: "google",
      expectedModel: ticket.expectedModel || pricing.google.model,
      reservationCents: ticket.reservationCents || budgetPolicy.live.cents,
      priceVersion: ticket.priceVersion || pricing.version,
    };
  }
  try {
    const { pool } = await import("@workspace/db");
    const result = await pool.query(
      `DELETE FROM jarvis_live_tickets t USING jarvis_usage_events e
        WHERE t.id=$1 AND t.origin=$2 AND t.expires_at>now() AND e.id=t.reservation_id AND e.budget_id=t.budget_id
        RETURNING e.id,e.budget_id AS "budgetId",e.expected_model AS "expectedModel",
          e.reservation_cents AS "reservationCents",e.reservation_price_version AS "priceVersion"`,
      [hash(token), origin],
    );
    const row = result.rows[0];
    return row ? { ...row, operation: "live", provider: "google" } as BudgetReservation : null;
  } catch {
    return null;
  }
}

export const liveBounds = {
  seconds: budgetPolicy.liveSessionSeconds,
  audioBytes: 16000 * 2 * budgetPolicy.liveSessionSeconds,
  textBytes: 8000,
  turns: 8,
  outputTokensPerTurn: 512,
};
