# Setup

Agent-facing setup for **Pep Talk AI** — an all-TypeScript pnpm monorepo.

## Layout

```
apps/web     SvelteKit 5 frontend + API (auth, token minting, profile ingestion)
apps/agent   LiveKit Node voice-agent worker (separate long-running process)
packages/shared   types, env loader, Moss/OpenAI/Supabase server helpers
supabase/migrations   Postgres schema (profiles, sessions, storage, RLS)
```

The voice agent is **not** part of the SvelteKit server — LiveKit dispatches jobs to it as its own worker process. Both apps share `packages/shared`.

## Prerequisites

- **Node 22+** (`nvm install 22 && nvm use 22`). pnpm 11 and `@livekit/agents` require it.
- **pnpm** via corepack: `corepack enable && corepack prepare pnpm@latest --activate`
- **Supabase CLI** — already a dev dependency; run via `pnpm dlx supabase` or `npx supabase`.

## Install

```bash
pnpm install
```

Native build scripts (`onnxruntime-node` for the VAD, `esbuild`, `@ffmpeg-installer`, `@tailwindcss/oxide`) are allowlisted in `pnpm-workspace.yaml` under `allowBuilds`. If a new one is blocked, set it to `true` there and re-run `pnpm install`.

## Environment

Copy the examples and fill in real values (both files are gitignored):

```bash
cp apps/web/.env.example apps/web/.env
cp apps/agent/.env.example apps/agent/.env
```

| Var                                                      | Where       | Notes                                                                                                                                              |
| -------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_ANON_KEY`       | web         | project URL + **publishable/anon** key                                                                                                             |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`             | agent       | same URL + **secret** service-role key (never in the browser)                                                                                      |
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | web + agent | LiveKit Cloud project (also powers Inference STT/TTS)                                                                                              |
| `MINIMAX_API_KEY` / `MINIMAX_BASE_URL` / `MINIMAX_MODEL` | agent       | conversation LLM via an OpenAI-compatible endpoint. Defaults target minimax; can point at OpenAI (`https://api.openai.com/v1`, e.g. `gpt-4o-mini`) |
| `OPENAI_API_KEY` / `OPENAI_SUMMARY_MODEL`                | agent       | end-of-session structured scoring (needs a model with JSON-schema `response_format`, e.g. `gpt-4o-2024-08-06`)                                     |
| `MOSS_PROJECT_ID` / `MOSS_PROJECT_KEY`                   | agent       | knowledge + transcript indexing                                                                                                                    |
| `UNSILOED_API_KEY`                                       | web         | résumé parsing                                                                                                                                     |

`.mcp.json` (coding-agent MCP servers) reads `SUPABASE_ACCESS_TOKEN`, `MOSS_PROJECT_ID`, `MOSS_PROJECT_KEY` from the environment via `${VAR}` expansion.

## Database

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push                                   # apply migrations
npx supabase gen types typescript --linked --schema public > apps/web/src/lib/database.types.ts
```

Schema: `profiles` (1:1 with `auth.users`, holds links + parsed `profile_text`), `sessions` (boost + transcript + share slug), a private `resumes` storage bucket, owner-only RLS plus a public-read policy on shared sessions. A signup trigger auto-creates each user's profile row.

## Run (local)

Two processes, two terminals (Node 22 active in both):

```bash
pnpm --filter agent dev    # LiveKit worker — wait for "registered worker"
pnpm --filter web dev      # http://localhost:5173
```

Flow: sign up/in → **Profile** (add LinkedIn/GitHub/résumé) → **Hype me** (talk to Pep) → **History** (boost + transcript, share a public card at `/hype/<slug>`).

## Quality

```bash
pnpm lint     # eslint + prettier (web lints itself, Svelte-aware)
pnpm test     # vitest (shared + web)
pnpm build    # typecheck all + web production build
pnpm --filter web run check   # svelte-check
```

## Deployment

DigitalOcean deployment is deferred. The agent containerizes as a worker (`node`/`tsx src/agent.ts start`); the web app uses `@sveltejs/adapter-node`. Use `doctl` when provisioning (keep spend < $20).
