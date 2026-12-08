import path from "node:path";
import fs from "node:fs";
import express, { type Express, type ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { CLERK_PROXY_PATH, clerkProxyMiddleware, getClerkProxyHost } from "./middlewares/clerkProxyMiddleware";
import { HttpError } from "./vox/errors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(express.json({ limit: "22mb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));
const sessionSecret = process.env.SESSION_SECRET || "development_voxbrand_secret_key_1234567890";
app.use(cookieParser(sessionSecret));
if (process.env.CLERK_SECRET_KEY) {
  app.use(clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(getClerkProxyHost(req) ?? "", process.env.CLERK_PUBLISHABLE_KEY),
  })));
} else {
  app.use((req: any, _res, next) => {
    let userId = process.env.DEV_USER_ID || "guest-local-user";
    let sessionId = "local-session";
    const raw = req.cookies?.vox_auth || req.signedCookies?.vox_auth;
    if (raw) {
      try {
        const u = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (u?.id) {
          userId = u.id;
          sessionId = u.session || `sess_${u.id}`;
        }
      } catch {}
    }
    req.auth = () => ({ userId, sessionId, tokenType: "session_token" });
    req.auth[Symbol.for("@clerk/express.auth")] = true;
    next();
  });
}
// Same-origin web requests only. No permissive cross-origin credentials.
app.use((req, res, next) => {
  if (["POST", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.get("origin");
    const host = req.get("x-forwarded-host") ?? req.get("host");
    if (origin) {
      try {
        if (new URL(origin).host !== host) { res.status(403).json({ error: "Cross-origin actions are not allowed." }); return; }
      } catch { res.status(403).json({ error: "Invalid request origin." }); return; }
    }
    if (!req.is("application/json")) { res.status(415).json({ error: "Use JSON requests." }); return; }
  }
  next();
});

app.use("/api", router);

const candidatePaths = [
  path.resolve(process.cwd(), "artifacts/voxbrand/dist/public"),
  path.resolve(import.meta.dirname, "../../voxbrand/dist/public"),
  path.resolve(import.meta.dirname, "../../../artifacts/voxbrand/dist/public"),
];
const frontendDist = candidatePaths.find(p => fs.existsSync(p));
if (frontendDist) {
  logger.info({ frontendDist }, "Serving compiled VoxBrand frontend from unified port");
  app.use(express.static(frontendDist));
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api")) {
      return res.sendFile(path.join(frontendDist, "index.html"));
    }
    next();
  });
}
const errors: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof HttpError) { res.status(error.status).json({ error: error.message }); return; }
  if (error?.type === "entity.too.large") { res.status(413).json({ error: "The audio upload is too large. Record a shorter clip." }); return; }
  if (error instanceof SyntaxError) { res.status(400).json({ error: "Invalid JSON request." }); return; }
  // Do not log SDK request objects, transcripts, delivery labels or secrets.
  req.log.error({ errorType: error?.name ?? "Error", status: error?.status ?? 500 }, "Request failed");
  res.status(503).json({ error: "The service is temporarily unavailable. Please try again. Your previous conversation is preserved." });
};
app.use(errors);

export default app;
