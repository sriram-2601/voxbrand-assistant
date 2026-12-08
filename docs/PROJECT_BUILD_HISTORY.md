# VoxBrand: build history and current state

## Starting point

VoxBrand began as a voice-first shopping and support demo. It had sample
Amazon-style and Flipkart-style catalogues, a sample telecom knowledge base,
an assistant that could recommend products, a simulated cart and checkout,
brand settings, conversation history, and demo analytics. Those catalogues,
prices, policies, and orders were illustrative; they were not connected to
retailers or payment systems.

The project already had a React/Vite frontend, an Express API, Clerk sign-in,
OpenAI integration, and PostgreSQL-backed session data, with optional MongoDB
support for the demo repository. That existing product and its legacy demo were
kept instead of replacing the project wholesale.

## What changed, in order

### 1. Kept the original demo separate

- Preserved the original commerce flow under `/commerce-demo`.
- Kept its sample-data disclaimers and did not represent simulated orders as
  real purchases.
- Made the computer assistant the new home page and primary navigation item.

### 2. Built a permissioned browser assistant

- Added a downloadable Chrome/Edge Manifest V3 companion extension in
  `extensions/voxbrand-companion/`.
- Added app pairing and exact-origin permissions, per-site host grants, and a
  temporary control switch.
- Limited automation to the selected browser tab and ordinary visible page DOM.
- Allowed permitted pages to be opened, read, and scrolled. Clicks, typing, and
  selections pause for approval in the extension popup.
- Added safeguards for stale page observations, replayed approvals, sensitive
  fields, login and checkout pages, cross-origin navigation, and irreversible
  actions.
- Kept passwords, one-time codes, payment data, final booking confirmation,
  and payment under the user's direct control.
- Added `scripts/build-companion.mjs` to package the extension for download.

### 3. Added live AI services

- Added one-step, grounded browser planning and cited live web research in
  `artifacts/api-server/src/jarvis/agent.ts`.
- Connected continuous Gemini Live voice through the server-side relay in
  `artifacts/api-server/src/jarvis/live.ts` and `live-relay.ts`.
- Kept the Gemini API key in server Secrets; the browser uses a short-lived,
  single-use app ticket and never receives the long-lived key.
- Added conversation tools for live research, browser tasks, and cancellation.
- Added explicit handling for missing provider configuration and provider
  failures; there are no sample answers or simulated live results in the new
  assistant.

### 4. Added account-level spending safeguards

- Added shared daily per-account request limits and conservative up-front
  reservations for planning, research, and live voice.
- Applied reservations before provider work. Reservations are retained when a
  call fails or usage cannot be confirmed; no automatic refund or paid top-up is
  performed.
- Kept the hard voice-session duration, request, audio, text, and response
  bounds on the server.
- Added a separate usage ledger that records provider-returned token counts and
  calculates estimated provider-list-price amounts. The ledger stores numeric
  usage and model/pricing metadata, not prompts, page text, audio, credentials,
  or provider access tokens.
- The budget view now compares reserved amounts with known estimates, shows
  pending or uncertain usage, and flags estimates that exceed their reservation
  or were calculated under a different model/rate-card version.

### 5. Updated the interface and operating instructions

- Reworked the home page around the computer assistant, continuous voice,
  task/research modes, extension setup, connection status, and transparent
  limits.
- Kept the previous commerce UI available as a clearly labeled legacy demo.
- Documented extension setup, provider setup, privacy, permission boundaries,
  and known limits in `README.md`.
- Added the reusable build prompt in
  [`VOXBRAND_MASTER_PROMPT.md`](./VOXBRAND_MASTER_PROMPT.md).

## Main implementation areas

| Area | Location |
| --- | --- |
| Primary assistant page | `artifacts/voxbrand/src/pages/computer.tsx` |
| Browser-assistant orchestration | `artifacts/voxbrand/src/lib/jarvis/` |
| Gemini Live audio client and worklet | `artifacts/voxbrand/src/lib/jarvis/use-live-voice.ts`, `artifacts/voxbrand/public/jarvis-capture.js` |
| Browser companion source | `extensions/voxbrand-companion/` |
| Server-side assistant and live relay | `artifacts/api-server/src/jarvis/` |
| Assistant HTTP and budget routes | `artifacts/api-server/src/routes/jarvis.ts` |
| API contract source | `lib/api-spec/openapi.yaml` |
| PostgreSQL budget and usage schema | `lib/db/src/schema/jarvis-budgets.ts` |
| Companion safety tests | `scripts/tests/companion.test.mjs` |
| Assistant budget and relay tests | `scripts/tests/jarvis.test.ts` |

## Where the project stands

- Gemini Live token creation and live-session setup have been verified with the
  configured server secret.
- Live web research has been exercised against the real provider, and the
  browser planner has been checked for clarification behavior.
- Automated companion tests check permission boundaries, approval replay,
  sensitive inputs, stale page snapshots, and checkout protections.
- Type checks and desktop/mobile preview checks have been run during
  implementation.
- Real microphone/speaker behavior and installation in the user's own Chrome or
  Edge profile still require that local browser and microphone. The server
  cannot install an extension or grant browser permissions for the user.

## Important limits

This is not a universal autonomous computer operator. It does not control the
operating system, terminal, filesystem, or every website; it cannot guarantee
that sites permit automation; it does not bypass site access controls; and it
does not finish purchases or make payments. The assistant does not train on
scraped store data. It uses current page observations and web search for the
requested task.
