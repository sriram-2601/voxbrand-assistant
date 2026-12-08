# VoxBrand

## Build notes

- [Build history and current project state](./docs/PROJECT_BUILD_HISTORY.md)
- [Reusable project build prompt](./docs/VOXBRAND_MASTER_PROMPT.md)

## Computer assistant (current primary app)

The home page is now a **real, permissioned browser assistant**, separate from the preserved legacy commerce demo at `/commerce-demo`. It does not use the sample catalogue, mock orders or simulated brand integrations.

### Connect your computer

1. Open the app in desktop **Chrome or Edge** and sign in.
2. Download the companion ZIP from the home page and unzip it.
3. Open `chrome://extensions` (or `edge://extensions`), enable Developer mode, choose **Load unpacked**, and select the extracted folder containing `manifest.json`.
4. Open the extension popup. Paste the **exact app origin** displayed on the setup panel. Click **Pair this app** and accept the browser's permission prompt. You must trust the origin you pair.
5. Reload the app tab. Grant each target site's exact HTTPS origin in the extension popup, for example `https://www.google.com`, `https://www.amazon.in`, or your chosen travel site. Redirected subdomains need their own grant.
6. Click **Enable for 15 minutes**. Ask the assistant to open a permitted site. Alternatively, open a permitted site yourself and choose **Use current tab for tasks** in the extension popup.
7. Read/open/scroll actions can run automatically. Every click, text entry and selection pauses until you open the extension popup and approve the **exact site, element and value**. Reject unexpected actions. Approval expires after two minutes and is consumed once.
8. Review final booking/order details yourself on the provider site. Login, CAPTCHA, sensitive details, checkout and final payment are intentionally manual. This version does **not** autonomously finish purchases.

You can disable control or **Unpair and revoke all access** in the popup. Unpairing removes extension permissions; reload/close old app tabs. No global computer, filesystem, terminal, email or desktop access is granted.

### Continuous voice

The new assistant uses **Gemini Live directly**, not the managed Gemini proxy, which does not support Live. Add `GEMINI_API_KEY` through the workspace Secrets tooling using a Google AI Studio key with Live API access and quota. It must never be exposed as a `VITE_` key. Google bills this direct usage separately. `GEMINI_LIVE_MODEL` optionally overrides the current default `gemini-3.8-live`; availability depends on your Google project.

The server exchanges the long-lived key for a single-use, short-lived token after app sign-in. The browser streams PCM microphone audio directly to Google via WebSocket. Automatic voice detection supports consecutive turns and spoken interruption without pressing the microphone repeatedly. Mute stops audio transmission; **End session** releases the microphone and cancels pending work. The client attempts bounded reconnection/session resumption and reports connection failures rather than switching to a fake voice.

Browser tasks and live web research are exposed as voice tools. Search uses the existing managed OpenAI integration and may incur Replit AI usage. Web research also works via text, without Gemini or the extension. It does not guarantee a bookable fare: exact availability and final price must be checked on the provider website.

### Privacy and limits

- Site permissions let the companion share **rendered page text and labeled controls** with the app's AI planner during your task. Only the current task tab is read, not your other tabs. Do not grant access to private messaging, banking, medical or other sensitive sites.
- Page content is untrusted. The planner is told to ignore website instructions; extension-side permission and approval boundaries do not depend solely on model compliance.
- Sensitive input fields and recognized login/checkout pages are blocked. These checks are defense-in-depth, **not a guarantee that every website labels sensitive content correctly**. Inspect the tab and proposed actions before approving.
- Website text and task prompts reach the server/provider for reasoning. The new assistant does not persist them in the database or browser storage. The visible transcript exists in the current tab's memory only. Clear it to end voice and remove local context.
- No model training or fine-tuning on stores is performed. Live page observations and live search supply current information instead.
- The extension only handles the main document's ordinary DOM. Cross-origin frames, closed shadow roots, custom widgets and anti-bot protections may require manual interaction. Browser-generated input events may be rejected by some sites.
- There is no promise of universal Amazon, airline or store access. Respect each site's terms and access controls. Never bypass CAPTCHA, MFA or automation restrictions.
- A task is bounded to 12 steps per run. Follow-up commands can continue; Clear starts fresh. Cancellation cannot undo an action already executed. Check the target page before retrying after timeout.
- Site access is persistent until revoked, while browser control expires after 15 minutes. The paired origin is a security boundary: use a trusted stable domain when publishing and unpair old development domains.
- The signed-in budget panel separates pre-call reservations from server-reported provider usage estimates, marks missing reports as uncertain, and links to the reviewed model rate cards. See [`BUDGETS.md`](./artifacts/api-server/src/jarvis/BUDGETS.md) for rate assumptions and hard limits.

### Implementation and checks

`extensions/voxbrand-companion/` contains readable Manifest V3 extension source. `scripts/build-companion.mjs` creates the downloadable ZIP before frontend dev/build; no external ZIP tool is required. The ZIP is generated, not committed.

`artifacts/api-server/src/jarvis/` implements grounded one-step browser planning and source-cited web research. `/api/jarvis/*` is declared in OpenAPI. Mutating endpoints require Clerk sign-in, same-origin JSON requests and rate limiting. The backend never receives browser cookies or site credentials.

Run `node --test scripts/tests/companion.test.mjs` for permission, approval, replay and blocked-page checks, then `pnpm run typecheck`. Real microphone behavior and installed-extension workflows must also be verified on a desktop browser. Missing Google credentials or an uninstalled companion is shown as unavailable, not simulated.

---

## Legacy commerce MVP

A functional, voice-first commerce and customer-support MVP for multi-brand websites. Built with React, Vite, Tailwind CSS, Framer Motion, Lucide, Node.js, Express, OpenAI and Clerk.

## What works

- Public voice-assistant playground, welcome page, brand selection, product discovery, comparison, history, integration settings and session analytics.
- OpenAI transcription → grounded GPT reasoning → OpenAI-generated spoken reply. Browser microphone permission is required. Recording automatically stops after silence or 45 seconds. Click the microphone during playback to interrupt; stop and mute controls are available.
- Text chat, progressive structured requirements, session memory and catalogue-backed product recommendations.
- Amazon-style and Flipkart-style sample shopping adapters; a Jio-style sample support knowledge base.
- Add/remove cart items, review a full checkout quote, explicit signed-in confirmation and track simulated orders.
- Signed-in brand configuration creation and editing; custom knowledge bases and adapter URL metadata.
- Demo support requests, 1–5 conversation feedback and actual current-browser-session analytics.
- Dark/light themes and responsive layouts.

**These are unaffiliated simulations.** All catalogue prices, ratings, availability, specifications, plans and policies are illustrative sample data. No official Amazon, Flipkart or Jio API is connected. No order, payment, recharge, shipment or real support escalation occurs.

## Quick start on Replit

1. Use `pnpm install` at the repository root (Node.js 24).
2. Enable the OpenAI AI Integration and Clerk Auth. Their credentials are injected server-side; the frontend receives only Clerk's publishable key. OpenAI usage is billed to the builder's Replit credits.
3. Supply `SESSION_SECRET` through Secrets. Do not commit secrets.
4. Default persistence uses the provisioned PostgreSQL database as a session-document store. Apply its development schema with `pnpm --filter @workspace/db run push`.
5. Run the existing managed **API Server** and **VoxBrand** workflows. They supply `PORT` and `BASE_PATH` and route `/api` to Express and `/` to Vite.
6. Open VoxBrand, choose a sample brand, allow microphone access and describe a product. Compare matching sample products, add one to the cart, review checkout, sign in and explicitly confirm the demo.

## MongoDB

The requested MongoDB implementation is included, but no MongoDB service/URI is provisioned with this project. Set `MONGODB_URI` through Secrets to activate Mongoose persistence; a configured MongoDB connection fails explicitly rather than falling back if unavailable.

- Schema: `artifacts/api-server/src/vox/mongo-models.ts`.
- Repository: `artifacts/api-server/src/vox/repository.ts`.
- MongoDB stores text transcripts, structured requirements, sample cart/order records, configurations, support requests and analytics. It does not store audio bytes.
- MongoDB session documents have a seven-day TTL index.
- PostgreSQL demo schema: `lib/db/src/schema/vox-sessions.ts`.

**Storage limitation:** the current MongoDB mutation serializer is single-process. Before scaling the MongoDB variant across processes, implement optimistic version checks or MongoDB transactions/distributed locking. The default PostgreSQL repository uses advisory locks across instances.

## Project layout

| Path | Purpose |
| --- | --- |
| `artifacts/voxbrand` | React application and original SVG sample-product illustrations |
| `artifacts/api-server/src/vox/ai.ts` | Voice processing, structured AI reasoning and grounded recommendations |
| `artifacts/api-server/src/vox/catalogue.ts` | Demo adapters, knowledge bases and sample product catalogue |
| `artifacts/api-server/src/vox/commerce.ts` | Validated cart, quotes, explicit checkout confirmation and support actions |
| `artifacts/api-server/src/vox/repository.ts` | Session document persistence |
| `artifacts/api-server/src/routes/voxbrand.ts` | Validated API endpoints and authorization |
| `lib/api-spec/openapi.yaml` | Source of truth for API contracts |
| `.env.example` | Environment variable names only |

## Development

```sh
pnpm install
pnpm --filter @workspace/api-spec run codegen
pnpm --filter @workspace/db run push  # PostgreSQL development demo only
pnpm run typecheck
```

Use the existing managed workflows to run the application in Replit; do not start duplicate services. Outside Replit, run the service scripts with your own `PORT`, frontend `BASE_PATH=/`, and same-origin reverse proxy routing `/api` to Express. FFmpeg must be installed for browser-audio conversion. HTTPS is required for microphone permissions except on localhost.

## Authorized brand integration

Custom URL fields are **configuration metadata only** and are never fetched. This intentionally prevents SSRF and unauthorized API access. Adding a brand URL does not connect it.

To implement a live brand adapter:

1. Obtain the brand's authorization and official API documentation.
2. Implement explicit catalogue/cart/order operations behind a validated adapter; never let model output select arbitrary URLs or execute code.
3. Replace sample catalogue and knowledge-base data with authoritative, timestamped data.
4. Add real account ownership checks and brand authorization.
5. Send customers to the brand's authorized checkout. Never request card details, OTPs or passwords in conversation.
6. Connect a real help-desk provider before claiming a human was notified.

No checkout confirmation endpoint accepts an AI-generated instruction as customer consent. The frontend must present the full server-calculated quote, then call `/api/checkout/confirm` with its one-use quote ID and `confirmed: true` after a customer click. Quotes expire after 10 minutes or any cart change.

## Security and data boundaries

- HttpOnly, signed, same-site guest-session cookies. Opaque session identifiers are hashed before storage.
- Conversations, carts, configurations, orders and analytics are scoped to the browser session. Signing in guards protected actions, but this MVP does not synchronize browser-session data across devices or provide a multi-tenant admin organization.
- Clerk is required to save/edit integrations or confirm simulated checkout; guests can discover products and prepare a quote.
- Request validation, same-origin write checks, rate limits, input limits and secure headers.
- AI actions are allowlisted and validated; no arbitrary code, browsing or unrestricted network requests.
- Sensitive input patterns such as card numbers and labeled passwords/OTPs are rejected. This is a guardrail, not a complete data-loss-prevention system.
- Application logs omit transcripts, audio, cookies, credentials and delivery labels.
- Audio clips are held in memory for the turn only; text transcripts are saved and sent to the AI provider for reasoning. Use fictitious delivery labels, not actual addresses.
- PostgreSQL documents are ignored after seven days of inactivity; add a scheduled cleanup policy before public production use. MongoDB uses TTL cleanup.

## Publishing

Use Replit's **Publish** flow for the registered web and API services; do not publish only the Vite frontend. Keep managed integration variables and `SESSION_SECRET` configured. When using the default PostgreSQL store, Publish applies the development schema changes through its managed migration flow. Production Clerk has its own user store and uses the managed proxy configuration.

Before using this with real customers, complete a security/privacy review, add monitoring and cost controls, decide on transcript retention, verify browser microphone and signed-in checkout on actual devices, and connect authorized brand APIs. For the MongoDB variant, complete cross-process concurrency safeguards before horizontal scaling.

## Known MVP limits

- Turn-based voice, not low-latency WebRTC streaming. Automatic interruption requires clicking the microphone; always-on voice activity detection during speaker playback is not implemented.
- Text messages return text; recorded voice messages return a transcript and AI-generated audio.
- Analytics are real events for the current browser session, not global brand analytics.
- Support escalation and order tracking are simulations, never live integrations.
- Checkout is a demo confirmation, not a payment gateway.
