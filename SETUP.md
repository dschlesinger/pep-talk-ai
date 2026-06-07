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
| `SUPABASE_AUTH_EXTERNAL_GITHUB_CLIENT_ID` / `..._SECRET` | root `.env` | GitHub OAuth login. Read from the **project-root** `.env` and substituted into `supabase/config.toml` by the Supabase CLI (see GitHub OAuth below) |

`.mcp.json` (coding-agent MCP servers) reads `SUPABASE_ACCESS_TOKEN`, `MOSS_PROJECT_ID`, `MOSS_PROJECT_KEY` from the environment via `${VAR}` expansion.

## Database

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push                                   # apply migrations
npx supabase gen types typescript --linked --schema public > apps/web/src/lib/database.types.ts
```

Schema: `profiles` (1:1 with `auth.users`, holds links + parsed `profile_text`), `sessions` (boost + transcript + share slug), a private `resumes` storage bucket, owner-only RLS plus a public-read policy on shared sessions. A signup trigger auto-creates each user's profile row.

### GitHub OAuth (social login)

The `[auth.external.github]` provider in `supabase/config.toml` is enabled and reads its
credentials from the project-root `.env` (`SUPABASE_AUTH_EXTERNAL_GITHUB_CLIENT_ID` /
`SUPABASE_AUTH_EXTERNAL_GITHUB_SECRET`). The CLI auto-substitutes these on `supabase start`.

1. In the [GitHub OAuth app](https://github.com/settings/developers), set the **Authorization
   callback URL** to your Supabase auth callback:
   - Local stack: `http://127.0.0.1:54321/auth/v1/callback`
   - Remote project: `https://<project-ref>.supabase.co/auth/v1/callback`
2. Put the client ID + secret in the root `.env` (already gitignored).
3. **Local:** `npx supabase stop && npx supabase start` for the config to take effect.
4. **Remote (deployed/linked project):** local `config.toml` does _not_ apply — enable the
   provider in the Dashboard (Auth → Providers → GitHub) or push it with
   `npx supabase config push`. The running dev app points at the remote project, so GitHub
   login from `localhost:5174` uses the **remote** provider config.

## Run (local)

Two processes, two terminals (Node 22 active in both):

```bash
pnpm --filter agent dev    # LiveKit worker — wait for "registered worker"
pnpm --filter web dev      # http://localhost:5173
```

Flow: sign up/in → **Profile** (add LinkedIn/GitHub/résumé) → **Hype me** (talk to Pep) → **History** (boost + transcript, share a public card at `/hype/<slug>`).

**Ending a session / scoring latency:** scoring + persistence run in the agent's
shutdown callback, which only fires once the agent leaves the room. The session is
1:1, so the agent passes `inputOptions: { deleteRoomOnClose: true }` to
`session.start()` (`apps/agent/src/agent.ts`): when the user disconnects, the room is
deleted immediately and the agent shuts down within ~1–2s, so the scored boost appears
in the session page's inline card right away. Without it the agent lingers until the
room's empty/departure grace period (minutes on LiveKit Cloud), and the client poll
(`/api/sessions/result`, 30s budget) times out before the row is written.

**Echo / "agent talks to itself":** if the agent's own voice reaches the user's mic it gets transcribed as user speech and Pep starts answering himself. The client enables WebRTC echo cancellation (`audioCaptureDefaults` in `session/+page.svelte`) and the agent requires ≥2 words / 700 ms before treating audio as an interruption, which covers headset/earbud use. If it still loops on **loudspeakers**, add LiveKit Krisp background voice cancellation in the agent (paid LiveKit Cloud add-on): `pnpm --filter agent add @livekit/noise-cancellation-node`, then pass `inputOptions: { noiseCancellation: BackgroundVoiceCancellation() }` to `session.start()` in `apps/agent/src/agent.ts`. Don't also enable a Krisp filter in the frontend if you do this.

## Quality

```bash
pnpm lint     # eslint + prettier (web lints itself, Svelte-aware)
pnpm test     # vitest (shared + web)
pnpm build    # typecheck all + web production build
pnpm --filter web run check   # svelte-check
```

## Deployment

### Agent → LiveKit Cloud Agents

The voice worker deploys to **LiveKit Cloud Agents**: LiveKit builds the image from the root `Dockerfile` and runs it on the same project that already serves media, so dispatch keeps working unchanged. The image is verified to build and run (`docker build -t pep-talk-agent .` from the repo root).

Key facts baked into the setup:

- **Build context is the repo root**, not `apps/agent` — this is a pnpm-workspace monorepo and the agent imports `@pep/shared`. The `Dockerfile` and `.dockerignore` live at the root; run all `lk agent` commands from there.
- **Base image is `node:22-trixie-slim`** (glibc 2.41), not the default bookworm slim (glibc 2.36): the Moss native binding (`@moss-dev/moss-core`) requires `GLIBC_2.38`.
- The agent runs via **`tsx`** (`pnpm --filter agent start`) — no compile step; `@pep/shared` is consumed as raw TS through the workspace symlink.

Steps (require provisioning a LiveKit Cloud resource — confirm before running):

```bash
# 1. Install the LiveKit CLI (not yet installed on this machine)
curl -sSL https://get.livekit.io/cli | bash          # or: brew install livekit-cli

# 2. Authenticate + pick the project (opens a browser)
lk cloud auth
lk project list                                       # then, if needed:
lk project set-default "<project-name>"

# 3. First deploy — from the REPO ROOT. Generates livekit.toml (agent id + project)
#    and loads runtime secrets. LIVEKIT_URL/API_KEY/API_SECRET are injected
#    automatically and must NOT be in the secrets file.
lk agent create --secrets-file=apps/agent/.env

# 4. Subsequent deploys / secret rotation
lk agent deploy                                       # rebuild + rolling deploy
lk agent update-secrets --secrets-file=apps/agent/.env
lk agent status        # status + replica count
lk agent logs          # live log tail
```

Secrets to set (everything in `apps/agent/.env` **except** the `LIVEKIT_*` trio, which the CLI skips automatically): `MINIMAX_API_KEY`, `MINIMAX_MODEL`, `MINIMAX_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_SUMMARY_MODEL`, `MOSS_PROJECT_ID`, `MOSS_PROJECT_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

`livekit.toml` (generated by `lk agent create`) holds the agent id + project and is safe to commit. Rolling deploys give in-flight calls up to 1 hour to drain; keep the `prewarm` (Silero VAD load) under the 5-minute health-check window.

### Web → adapter-node host

The web app uses `@sveltejs/adapter-node`. Deploy it to any Node host (DigitalOcean App Platform / a droplet, etc.); use `doctl` when provisioning and keep spend < $20. For Vercel, swap to `@sveltejs/adapter-vercel`. The serverless route to watch is résumé parsing (Unsiloed) — mind the function timeout.
