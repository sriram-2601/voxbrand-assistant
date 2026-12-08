# Jarvis spending policy

Budgets belong to the authenticated Clerk account, not its IP, browser cookie,
extension pairing, or transcript. PostgreSQL and MongoDB both use atomic
conditional writes. Storage failure blocks the request before provider work.
No usage record expires with demo conversations.

Each UTC day has a $5 **reserved-cost** ceiling and operation request ceilings:

| Operation | Requests/day | Reservation |
| --- | ---: | ---: |
| Planning step | 50 | $0.10 |
| Live web research | 10 | $0.25 |
| New Live voice connection | 3 | $2.00 |

Both ceilings apply; for example, only two voice sessions fit within $5.
Reservations are committed before provider work and never automatically refunded
(including cancellation, timeout, unused tickets, invalid provider output, or
process failure). This deliberately favors spending safety over exact billing.
These are conservative application allowances, not a provider invoice or a
provider-level billing cap. Check provider billing separately for other projects,
taxes, pricing changes, or previously issued credentials.

## Reservation versus reported usage

Every new Jarvis reservation has a separate usage-ledger record. For planning
and research, the server records token counts returned by OpenAI. For Gemini
Live, the server reads the provider's numeric `usageMetadata` from the upstream
WebSocket and aggregates it for that reserved session. Browser-submitted usage
claims are never accepted.

On 2026-11-12, the estimator uses the published rates below for the pinned
models:

| Provider/model | Input | Cached input | Output | Other |
| --- | ---: | ---: | ---: | --- |
| OpenAI `gpt-5.4-mini` | $0.75 / 1M tokens | $0.075 / 1M | $4.50 / 1M | Web search $10 / 1,000 calls, plus model-priced search content |
| Google `gemini-3.8-live` | Text $0.75 / 1M; audio $3 / 1M | — | Text $4.50 / 1M; audio $12 / 1M | No Google Search grounding is enabled in Live |

Sources: [OpenAI pricing](https://developers.openai.com/api/docs/pricing),
[GPT-5.4 mini model rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini),
and [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing).
These are list-rate estimates. OpenAI requests use Replit's managed
integration, so the estimate is not a statement of the amount Replit will bill.
Google Live usage is billed directly by Google.

The UI reports known estimated amounts separately from reservations. Missing
or unpriceable provider usage is marked uncertain and is not treated as zero.
Expired, unused, and failed reservations are never refunded. A reservation
comparison is flagged if known estimated usage exceeds its held amount.
Provider model/rate versions are saved with the usage record; after changing
the pinned model or rates, update `pricing.version` in `budget.ts`. The UI then
flags old usage estimates so the owner can review the changed rate card. This
is an explicit versioned estimate, not an automatic provider price feed or an
invoice reconciliation.

The ledger contains only numeric token counts, model/rate identifiers,
reservation amounts, status, and estimated cost. It does not store prompts,
page content, transcripts, audio, provider credentials, or provider access
tokens. PostgreSQL writes the reservation counter and ledger row atomically.
MongoDB stores both in the same per-day budget document. A pending record with
no provider report becomes uncertain after two minutes; the reservation remains
committed.

Legacy demo AI also requires authentication and shares these same account
counters: a text turn uses the planning allowance; a recorded voice turn uses
the voice allowance and reserves before transcription, covering the full
transcription/reasoning/speech pipeline. New demo conversations and cookies do
not reset an account's budget.

The preserved legacy demo shares the same request counters, but its separate
transcription and speech pipeline is not currently included in the Jarvis
provider-usage estimator. Those reservations remain uncertain rather than
being presented as zero-cost calls.

## Bounded provider work

- Planning: pinned `gpt-5.4-mini`, 32 KB total UTF-8 input, 8,192 maximum
  completion tokens, no automatic retries.
- Research: same pinned model, 4,000-character query, 8,192 maximum output
  tokens, at most one web-search tool call, no automatic retries.
- Voice: pinned `gemini-3.8-live`, server-owned configuration, 60 seconds,
  60 seconds of mono PCM16/16kHz input (1,920,000 bytes), 8,000 total text/tool
  bytes, eight client text/tool requests, eight model responses (including
  interrupted responses), and 512 maximum generated tokens per response.
  No video, external files, arbitrary setup, Google search grounding, or
  session resumption. The server terminates the provider socket on disconnect,
  timeout, malformed input or exhausted bounds. Reconnection requires a new
  explicit reservation. Tool-triggered planning/research also reserve separately.
- Legacy reasoning: 32 KB aggregate UTF-8 prompt and 8,192 completion tokens.
  Recorded speech: at most 60 seconds of input and 4,000 characters of transcript;
  generated speech: at most 4,000 input characters and 1,024 output tokens.
  Transcription, reasoning and speech use zero automatic retries and explicit
  timeouts.

Google's published Live rates checked on 2026-11-12:
$0.75/M input text tokens, $3/M input audio tokens, $4.50/M output text tokens,
$12/M output audio tokens. The $2 reservation intentionally exceeds this small
session envelope, allowing for repeated context processing, interruptions and an
in-flight response at termination. Pricing reference:
https://ai.google.dev/gemini-api/docs/pricing
Re-evaluate allowances and bounds together before changing model or pricing.

## Credentials and persistence

`/jarvis/live-token` now returns an opaque application relay ticket, not a
Google auth token. Only its SHA-256 hash is stored; it expires after one minute,
is bound to the issuing browser origin and is atomically consumed once across
server instances. Google credentials remain in the server's HTTPS handshake
header and are never sent to the browser. Provider diagnostic messages and
resumption handles are not relayed.

The additive Drizzle tables are installed by the normal database push command
and post-merge setup. MongoDB uses separate `_id`-keyed models when configured;
it does not migrate or replace the existing database.

## Verification

Run `pnpm --filter @workspace/scripts exec tsx --test tests/jarvis.test.ts`.
It uses synthetic PostgreSQL accounts, cleans them afterward, and mocks the
Google WebSocket provider (no paid AI requests). It covers account isolation,
parallel reservations, shared cost ceilings, persistence, UTC rollover,
single-use origin-bound tickets, trusted setup, blocked inputs and interrupted
voice loops. Run the companion tests separately to check site permissions and
manual checkout safeguards: `node --test scripts/tests/companion.test.mjs`.
