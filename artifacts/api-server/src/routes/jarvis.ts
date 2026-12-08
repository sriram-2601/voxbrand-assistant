import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import rateLimit from "express-rate-limit";
import {
  GetJarvisStatusResponse, PlanComputerActionBody, PlanComputerActionResponse,
  ResearchLiveWebBody, ResearchLiveWebResponse, CreateLiveVoiceTokenResponse,
  GetJarvisBudgetResponse,
} from "@workspace/api-zod";
import { HttpError } from "../vox/errors";
import { plan, research } from "../jarvis/agent";
import { createToken, liveModel } from "../jarvis/live";
import { markUsageUncertain, readBudget, reserveBudget } from "../jarvis/budget";

const router: IRouter = Router();
router.use("/jarvis", (_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
router.get("/jarvis/status", (_req, res): void => {
  res.json(GetJarvisStatusResponse.parse({
    voiceConfigured: !!process.env.GEMINI_API_KEY,
    plannerConfigured: !!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    liveModel,
    purchases: "Manual final confirmation on the provider website; no automatic payments",
    message: "Real browser actions require the installed, paired companion and per-site permission. No sample data is used by this assistant.",
  }));
});
const throttle = rateLimit({
  windowMs: 60000, limit: 24, standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "Too many assistant requests. Please wait a minute." },
});
router.use("/jarvis", (req, _res, next) => {
  if (req.method !== "GET" && !getAuth(req).userId) throw new HttpError(401, "Sign in to use live research, browser planning and Gemini Live.");
  next();
}, throttle);
router.get("/jarvis/budget", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) throw new HttpError(401, "Sign in to view your assistant budget.");
  res.json(GetJarvisBudgetResponse.parse(await readBudget(userId)));
});
router.post("/jarvis/plan", async (req, res): Promise<void> => {
  const input = PlanComputerActionBody.safeParse(req.body);
  if (!input.success) throw new HttpError(400, "Invalid or oversized computer task.");
  if (Buffer.byteLength(JSON.stringify(input.data), "utf8") > 32000) throw new HttpError(400, "Planner context is too large. Clear the transcript and start a narrower task.");
  const reservation = await reserveBudget(getAuth(req).userId!, "plan");
  try {
    res.json(PlanComputerActionResponse.parse(await plan(input.data, reservation)));
  } catch (error) {
    await markUsageUncertain(reservation).catch(() => {});
    throw error;
  }
});
router.post("/jarvis/research", async (req, res): Promise<void> => {
  const input = ResearchLiveWebBody.safeParse(req.body);
  if (!input.success) throw new HttpError(400, "Enter a research question between 3 and 4000 characters.");
  const reservation = await reserveBudget(getAuth(req).userId!, "research");
  try {
    res.json(ResearchLiveWebResponse.parse(await research(input.data.query, reservation)));
  } catch (error) {
    await markUsageUncertain(reservation).catch(() => {});
    throw error;
  }
});
router.post("/jarvis/live-token", rateLimit({
  windowMs: 3600000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "Live session limit reached. Try again later." },
}), async (req, res): Promise<void> => {
  if (!process.env.GEMINI_API_KEY) throw new HttpError(503, "Gemini Live is not configured.");
  const origin = req.get("origin");
  if (!origin) throw new HttpError(400, "A same-origin browser request is required for live voice.");
  const reservation = await reserveBudget(getAuth(req).userId!, "live");
  try {
    res.json(CreateLiveVoiceTokenResponse.parse(await createToken(origin, reservation)));
  } catch (error) {
    await markUsageUncertain(reservation).catch(() => {});
    throw error;
  }
});
export default router;
