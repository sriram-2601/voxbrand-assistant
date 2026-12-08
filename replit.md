# VoxBrand

Permissioned personal browser assistant with continuous Gemini Live voice, live web research and a Chrome/Edge companion. Original commerce MVP remains at `/commerce-demo`.

## Run and operate

- Start existing managed workflows `artifacts/api-server: API Server` and `artifacts/voxbrand: web`.
- `pnpm run typecheck` checks all packages.
- `pnpm --filter @workspace/api-spec run codegen` regenerates API hooks and validation.
- `pnpm --filter @workspace/db run push` applies the PostgreSQL development demo schema.
- Read `README.md` for setup, MongoDB, security boundaries and publishing instructions.

## Product constraints

- User chose the **computer assistant**, not cloud-only automation: it must act in their own permissioned browser. Do not represent cloud browsing or sample catalogue answers as local computer control.
- Primary assistant must use real page observations/live search, never mock bookings, prices or universal brand access. Live data supplies context; it is not model training.
- New voice uses direct Gemini Live with a server-only `GEMINI_API_KEY` and short-lived client tokens. The managed Gemini integration cannot supply Live. Keep listening across turns, support interruption, and release the microphone on end/unmount.
- Browser companion grants per-site public HTTPS access. Read/open/scroll can be automatic; input actions require trusted extension-popup approval. Login, CAPTCHA and final checkout/payments remain manual. This deliberate safety boundary overrides requests for unrestricted autonomy.
- New assistant conversations are tab-memory-only; do not silently persist website contents or audio. Warn before broadening browser/OS access or data sharing.

- The legacy MVP was built around a functional shopping demo. The current user request supersedes demo-first behavior: the primary assistant must be real, permissioned and explicit about unavailable connections.
- Amazon, Flipkart and Jio integrations are unauthorized demo simulations only; never imply official affiliation.
- Prices, ratings, plans and policies must come from the explicitly labeled sample catalogue/knowledge base or a future authorized provider, never model invention.
- No real purchases, payments, recharges, shipments or human notifications. No card details or OTPs.
- Explicit customer confirmation is mandatory after checkout review.

## Architecture decisions

- OpenAPI is the API contract source of truth; regenerate after every change.
- OpenAI access uses the managed integration for browser planning, real web search, and the legacy demo. Never substitute browser speech synthesis.
- Legacy commerce voice remains turn-based; primary assistant voice uses Gemini Live automatic turn-taking.
- MongoDB schemas and repository are included; without a configured `MONGODB_URI`, the runnable demo uses the pre-provisioned PostgreSQL document store. This is intentional so the initial demo does not require an external database credential. Do not silently fall back if configured MongoDB is unavailable.
- Stored data and analytics belong to the browser session, not a global tenant dashboard. Clerk protects config saves and checkout confirmation. No cross-device account data sync is claimed.
- Custom API URLs remain metadata until an authorized, validated adapter is implemented. Never fetch model-supplied or arbitrary config URLs.

## Source locations

- Computer assistant client: `artifacts/voxbrand/src/lib/jarvis` and `src/pages/computer.tsx`.
- Computer assistant backend: `artifacts/api-server/src/jarvis` and `src/routes/jarvis.ts`.
- Browser companion: `extensions/voxbrand-companion`. Generated ZIP is rebuilt by frontend dev/build.
- Companion safety checks: `node --test scripts/tests/companion.test.mjs`.

- Frontend: `artifacts/voxbrand/src`.
- Backend domain modules: `artifacts/api-server/src/vox`.
- Backend routes: `artifacts/api-server/src/routes/voxbrand.ts`.
- PostgreSQL demo schema: `lib/db/src/schema/vox-sessions.ts`.
- MongoDB schema: `artifacts/api-server/src/vox/mongo-models.ts`.

## Gotchas

- FFmpeg is required to convert browser WebM/MP4/OGG recordings to WAV.
- React must satisfy Clerk's peer ranges; use the patched version in the workspace catalogue.
- API client TypeScript needs `dom.iterable`; Orval query generation is pinned to React Query v5.
- MongoDB multi-instance writes need optimistic concurrency or distributed locking before scaling; the default PostgreSQL path already uses advisory locks.
- Do not log AI SDK error objects: they can include request content. Log only error type/status.
