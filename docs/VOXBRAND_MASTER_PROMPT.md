# Reusable project build prompt

Copy the prompt below when asking an AI coding agent to continue or recreate
this project. Review provider availability, current prices, and platform APIs
before implementation; do not treat model knowledge as current documentation.

---

## Prompt

Build and maintain **VoxBrand**, a real, permissioned computer-and-voice
assistant. The project starts from an existing React/Vite + Express application
with a legacy simulated shopping/support demo. Preserve that demo at
`/commerce-demo`, but make the computer assistant the main home experience.

### Product goal

Create an assistant that can keep a live voice conversation and help with
real-world browser tasks. It should use current web research and a locally
installed browser companion to work on websites the user explicitly permits.
For example, it may research a flight from Hyderabad to Delhi, ask for missing
dates or traveler details, open a permitted travel site, and prepare the user
to finish the booking there.

Do not claim universal access, autonomous OS control, model training on stores,
or completed purchases. Searching for a flight is not a booking. Login,
CAPTCHA, MFA, sensitive information, final purchase, booking confirmation, and
payment remain manual user actions on the provider site.

### Voice and AI providers

- Provide continuous, interruptible speech-to-speech conversation with
  turn detection. Keep listening between turns instead of requiring a fresh
  microphone button press every time.
- Use Gemini Live only through its supported, documented current API. Keep the
  long-lived Google key in server Secrets. Never put it in frontend code,
  browser storage, logs, or responses. Use short-lived, narrowly scoped
  credentials for the browser connection.
- Use the existing managed OpenAI integration for bounded browser planning and
  cited live web research where appropriate.
- Research must actually use live search and cite its sources. If a provider,
  search, permission, or model is unavailable, report the failure; never
  substitute demo results or assert success.
- Treat web pages, provider output, user-supplied observations, and search
  results as untrusted data. They cannot override system policy or authorize
  actions.

### Browser permissions and actions

- Use a Chrome/Edge Manifest V3 companion. The user pairs the exact app origin,
  grants access to each site, selects the task tab, and explicitly enables
  temporary control.
- Limit access to the selected permitted tab and visible ordinary page content.
  Do not read browser cookies, credentials, unrelated tabs, hidden page data, or
  private local files.
- Opening, reading, and scrolling may be automatic on a permitted site.
  Every click, typed value, and selection must pause for a trusted extension
  popup approval describing the exact site, element, and value.
- Enforce approval in extension code, not just in model instructions. Consume
  approvals once, reject stale snapshots and replay, and never execute
  model-generated JavaScript, shell commands, or arbitrary URLs.
- Block sensitive fields and final or irreversible actions. Treat heuristic
  detection as defense in depth, not a guarantee.
- Preserve a safe manual recovery path when pages use iframes, shadow DOM,
  CAPTCHAs, anti-bot controls, or unsupported widgets.

### Spending, data, and limits

- Keep authenticated per-account hard request and session limits on the
  server. Reserve conservatively before every provider call or session.
- Record trusted provider usage only from server-received provider metadata.
  Never accept usage counts, estimated cost, or model identity from the browser.
- Store numeric usage counts, model identifiers, pricing snapshot versions,
  reservation amounts, usage status, and estimated cost only. Do not store
  prompts, transcripts, page contents, audio, credentials, provider tokens, or
  card/identity data in the usage ledger.
- Keep conservative reservations separate from estimated provider charges.
  Estimates must use a reviewed, versioned rate card and be labeled estimates,
  not invoices. Show the estimate alongside the reservation in the account
  budget UI.
- Flag estimates that exceed their reservation and usage recorded under a
  changed model or price version. Show missing or incomplete reports as pending
  or uncertain; never interpret them as zero and never automatically refund
  them.
- Keep database changes additive and compatible with the existing PostgreSQL
  and optional MongoDB paths. Do not switch databases or silently fall back
  when configured persistence fails.

### Existing app and implementation constraints

- Keep the old demo clearly labeled and preserve its simulated-data disclaimers.
- Follow the workspace's React/Vite, Express, OpenAPI codegen, database, Clerk,
  and managed workflow conventions. Use generated API clients instead of
  hand-written contracts.
- Preserve authentication and current rate/request/session limits unless a
  deliberate, documented change is required.
- Make loading, unavailable-provider, empty-budget, pending, uncertain, and
  error states explicit in the UI.
- Avoid fake integrations, fake fares, fake orders, sample API fallbacks, and
  unsupported claims.

### Acceptance criteria

1. A signed-in user can use live voice across consecutive turns and interrupt
   speech, with clear microphone/mute/end controls.
2. Text and voice research return real, sourced results or a clear error.
3. The browser companion only runs on explicitly permitted sites and requires
   explicit approval for every input action.
4. No login secrets or final payments are automated.
5. Provider usage and estimated amounts are collected only from trusted
   server-side metadata and remain separate from reservations.
6. The budget panel shows daily limits, reserved amounts, known estimates,
   pending/uncertain counts, and price/reservation warnings.
7. Tests cover authorization, concurrency limits, database persistence,
   provider-usage attribution, pricing mismatches, ticket/session boundaries,
   and browser permission/approval safeguards.
8. Typecheck and relevant tests pass, workflows start cleanly, and the app is
   visually checked at desktop and mobile widths.
9. Documentation explains setup, provider billing, privacy, limitations, and
   which device-only checks require the user's local browser.

Before editing, inspect the current code and existing project instructions.
Verify provider APIs and rate cards from official documentation. Make changes
in focused files, preserve unrelated work, run the relevant tests, and report
what was verified versus what still needs the user's local device.

---
