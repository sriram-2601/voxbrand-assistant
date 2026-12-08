import { randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import { sessionKey } from "./repository";

export const guestSession: RequestHandler = (req, res, next) => {
  const saved = req.signedCookies?.vox_session;
  const token = typeof saved === "string" && /^[a-f0-9]{64}$/.test(saved)
    ? saved : randomBytes(32).toString("hex");
  if (token !== saved) {
    res.cookie("vox_session", token, {
      signed: true, httpOnly: true, sameSite: "lax",
      secure: req.secure, maxAge: 7 * 24 * 60 * 60 * 1000, path: "/api",
    });
  }
  res.locals.voxSession = sessionKey(token);
  res.setHeader("Cache-Control", "no-store");
  next();
};
