import { Router, type IRouter, type RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { getAuth } from "@clerk/express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import * as api from "@workspace/api-zod";
import { getBrands, getBrand, brandProducts } from "../vox/catalogue";
import { loadDocument, withDocument } from "../vox/repository";
import { guestSession } from "../vox/session";
import { HttpError } from "../vox/errors";
import { event, now, conversation, getCart, addToCart, removeFromCart, prepare, confirm, support } from "../vox/commerce";
import { reason, transcribe, speak } from "../vox/ai";
import { reserveBudget } from "../jarvis/budget";

const router: IRouter = Router();
router.use(guestSession);
router.use(rateLimit({ windowMs: 60000, limit: 150, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many requests. Please wait a minute." } }));
const aiLimit = rateLimit({ windowMs: 60000, limit: 15, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Please wait a minute before another AI request." } });
const requireUser: RequestHandler = (req, res, next) => {
  if (!getAuth(req).userId) { res.status(401).json({ error: "Please sign in to save integrations or confirm demo checkout." }); return; }
  next();
};
const requireAiUser: RequestHandler = (req, res, next) => {
  if (!getAuth(req).userId) { res.status(401).json({ error: "Sign in to use paid AI. The legacy demo shares your daily assistant budget." }); return; }
  next();
};
function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new HttpError(400, "Invalid request. Please check the supplied fields.");
  return result.data;
}

router.get("/brands", async (_req, res): Promise<void> => {
  res.json(api.ListBrandsResponse.parse(getBrands(await loadDocument(res.locals.voxSession))));
});
router.post("/brands", requireUser, async (req, res): Promise<void> => {
  const input = parse(api.CreateBrandBody, req.body);
  const result = await withDocument(res.locals.voxSession, doc => {
    if (doc.configs.length >= 20) throw new HttpError(400, "The demo allows at most 20 custom brand configurations.");
    const brand = {
      ...input, id: `custom-${randomUUID().slice(0, 8)}`, type: "custom" as const,
      status: "Not connected", description: "Your custom brand configuration. Connect an authorized adapter before going live.",
      services: ["Knowledge base", "Demo support"], demo: true,
    };
    doc.configs.push(brand);
    event(doc, "integration", "Custom brand configuration saved");
    return brand;
  });
  res.status(201).json(api.CreateBrandResponse.parse(result));
});
router.patch("/brands/:id", requireUser, async (req, res): Promise<void> => {
  const { id } = parse(api.UpdateBrandParams, req.params);
  const input = parse(api.UpdateBrandBody, req.body);
  const result = await withDocument(res.locals.voxSession, doc => {
    const original = getBrand(doc, id);
    const updated = { ...original, ...input };
    doc.configs = [...doc.configs.filter(b => b.id !== id), updated];
    event(doc, "integration", "Brand configuration updated in this session");
    return updated;
  });
  res.json(api.UpdateBrandResponse.parse(result));
});
router.get("/products", async (req, res): Promise<void> => {
  const query = parse(api.ListProductsQueryParams, req.query);
  const doc = await loadDocument(res.locals.voxSession);
  let products = brandProducts(doc, query.brandId ?? "amazon");
  if (query.category && query.category !== "all") {
    const normalized = query.category.toLowerCase().replace(/s$/, "");
    products = products.filter(p => p.category === query.category || p.category === normalized);
  }
  if (query.maxPrice !== undefined) products = products.filter(p => p.price <= query.maxPrice!);
  if (query.search?.trim()) {
    const terms = query.search.toLowerCase().trim().split(/\s+/);
    products = products.filter(p => terms.every((t: string) => `${p.name} ${p.maker} ${p.category} ${p.specs.join(" ")}`.toLowerCase().includes(t)));
  }
  res.json(api.ListProductsResponse.parse(products));
});
router.get("/conversations", async (_req, res): Promise<void> => {
  const doc = await loadDocument(res.locals.voxSession);
  res.json(api.ListConversationsResponse.parse([...doc.conversations].reverse()));
});
router.post("/conversations", async (req, res): Promise<void> => {
  const { brandId } = parse(api.CreateConversationBody, req.body);
  const result = await withDocument(res.locals.voxSession, doc => {
    getBrand(doc, brandId);
    if (doc.conversations.length >= 100) throw new HttpError(400, "This browser session has reached the demo conversation limit.");
    const conv = { id: randomUUID(), brandId, title: "New conversation", createdAt: now(), messages: [], requirements: { features: [] }, products: [] };
    doc.conversations.push(conv);
    event(doc, "conversation", `New ${getBrand(doc, brandId).name} conversation`);
    return conv;
  });
  res.status(201).json(api.CreateConversationResponse.parse(result));
});
router.get("/conversations/:id", async (req, res): Promise<void> => {
  const { id } = parse(api.GetConversationParams, req.params);
  res.json(api.GetConversationResponse.parse(conversation(await loadDocument(res.locals.voxSession), id)));
});
router.post("/conversations/:id/messages", requireAiUser, aiLimit, async (req, res): Promise<void> => {
  const { id } = parse(api.SendMessageParams, req.params);
  const { content } = parse(api.SendMessageBody, req.body);
  if (!content.trim()) throw new HttpError(400, "Please enter a message.");
  conversation(await loadDocument(res.locals.voxSession), id);
  // Reserve outside the document lock, avoiding a second pooled connection
  // while holding the first. New conversations cannot reset the allowance.
  await reserveBudget(getAuth(req).userId!, "plan");
  const result = await withDocument(res.locals.voxSession, async doc => reason(doc, conversation(doc, id), content.trim(), "text"));
  res.json(api.SendMessageResponse.parse(result));
});
router.post("/conversations/:id/voice", requireAiUser, aiLimit, async (req, res): Promise<void> => {
  const { id } = parse(api.SendVoiceParams, req.params);
  const { audio } = parse(api.SendVoiceBody, req.body);
  // Check ownership before spending on transcription.
  conversation(await loadDocument(res.locals.voxSession), id);
  // One conservative voice reservation covers transcription, reasoning and speech.
  // It shares the Live allowance and commits before the first paid operation.
  await reserveBudget(getAuth(req).userId!, "live");
  const content = await transcribe(audio);
  const result = await withDocument(res.locals.voxSession, async doc => reason(doc, conversation(doc, id), content, "voice"));
  try {
    const spoken = await speak(result.reply);
    res.json(api.SendVoiceResponse.parse({ ...result, audio: spoken, audioFormat: "wav" }));
  } catch {
    // Explicit partial success: the transcript is saved and visible even if
    // voice output fails. Never silently substitute a robotic browser voice.
    res.json(api.SendVoiceResponse.parse({ ...result, reply: `${result.reply}\n\nAudio playback generation failed; your text response is available above.` }));
  }
});
router.post("/conversations/:id/feedback", async (req, res): Promise<void> => {
  const { id } = parse(api.SubmitFeedbackParams, req.params);
  const { rating } = parse(api.SubmitFeedbackBody, req.body);
  await withDocument(res.locals.voxSession, doc => { conversation(doc, id).feedback = rating; });
  res.json(api.SubmitFeedbackResponse.parse({ id, message: "Thank you. Your feedback has been saved." }));
});
router.get("/cart", async (req, res): Promise<void> => {
  const { brandId } = parse(api.GetCartQueryParams, req.query);
  res.json(api.GetCartResponse.parse(getCart(await loadDocument(res.locals.voxSession), brandId)));
});
router.post("/cart", async (req, res): Promise<void> => {
  const { brandId, productId, quantity } = parse(api.AddCartItemBody, req.body);
  const result = await withDocument(res.locals.voxSession, doc => addToCart(doc, brandId, productId, quantity));
  res.json(api.AddCartItemResponse.parse(result));
});
router.delete("/cart/:brandId/:productId", async (req, res): Promise<void> => {
  const { brandId, productId } = parse(api.RemoveCartItemParams, req.params);
  const result = await withDocument(res.locals.voxSession, doc => removeFromCart(doc, brandId, productId));
  res.json(api.RemoveCartItemResponse.parse(result));
});
router.post("/checkout", async (req, res): Promise<void> => {
  const { brandId, delivery } = parse(api.PrepareCheckoutBody, req.body);
  const result = await withDocument(res.locals.voxSession, doc => prepare(doc, brandId, delivery));
  res.json(api.PrepareCheckoutResponse.parse(result));
});
router.post("/checkout/confirm", requireUser, async (req, res): Promise<void> => {
  const { checkoutId, confirmed } = parse(api.ConfirmCheckoutBody, req.body);
  if (confirmed !== true) throw new HttpError(400, "Explicit customer confirmation is required.");
  const result = await withDocument(res.locals.voxSession, doc => confirm(doc, checkoutId));
  res.json(api.ConfirmCheckoutResponse.parse(result));
});
router.get("/orders", async (_req, res): Promise<void> => {
  res.json(api.ListOrdersResponse.parse((await loadDocument(res.locals.voxSession)).orders));
});
router.post("/support", async (req, res): Promise<void> => {
  const { brandId, message } = parse(api.CreateSupportRequestBody, req.body);
  const result = await withDocument(res.locals.voxSession, doc => support(doc, brandId, message));
  res.status(201).json(api.CreateSupportRequestResponse.parse(result));
});
router.get("/analytics", async (_req, res): Promise<void> => {
  const doc = await loadDocument(res.locals.voxSession);
  const feedback = doc.conversations.flatMap(c => c.feedback == null ? [] : [c.feedback]);
  res.json(api.GetAnalyticsResponse.parse({
    conversations: doc.conversations.length,
    voiceInteractions: doc.activity.filter(a => a.type === "voice").length,
    discoveries: doc.activity.filter(a => a.type === "discovery").length,
    cartEvents: doc.activity.filter(a => a.type === "cart").length,
    orders: doc.orders.length,
    satisfaction: feedback.length ? feedback.reduce((a, b) => a + b, 0) / feedback.length : null,
    activity: doc.activity.slice(0, 30),
    byBrand: getBrands(doc).map(b => ({ name: b.name, conversations: doc.conversations.filter(c => c.brandId === b.id).length })),
  }));
});
export default router;
