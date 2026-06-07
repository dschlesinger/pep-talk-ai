# Pep Talk AI

We are building a virtual hype agent. The user uploads their linkedin, resume, and github. They then communicate with a voice agent which attempts to hype them up as they probably feel sad. It also scores the hype boost quantatively ei (5 --> 9)

### Example business use cases

- None

## Components

- The project will consist of a **Svelte 5** frontend and a **Supabase** user auth and db
  - The frontend will consist of Three section.
    - a place for the user to put linkedin and github links as well as uploading a resume.
      - on saving new links / resume should be processed
    - Space for the agent to talk to the user, make it conversational similar to openais voice agent but also with some tool calls, if the agent thinks the user has been really boosted by a comment it should call a tool to do super hype which has a ui effect
    - And a space for a user to review past sessions, seeing the score boost from that section (starting and ending hype) as well as the transcript. There should be a share my hype option that shares a public facing hype card showing the boost and some highlights
  - The backend (svelte kit) will host all the agent logic

## Architecture & Implementation Status

All-TypeScript pnpm monorepo: `apps/web` (SvelteKit 5), `apps/agent` (LiveKit Node worker), `packages/shared` (types, env, Moss/OpenAI/Supabase helpers). Setup + run instructions in `SETUP.md`.

- **Agent process model:** the LiveKit voice agent runs as a _separate long-running Node worker_ (LiveKit's worker model), not inside the SvelteKit server. It shares all logic with the web app via `packages/shared` and lives in the same repo/language — the practical realization of "the backend hosts the agent logic" given LiveKit's architecture.
- **LLMs:** the conversation LLM is configured via `MINIMAX_*` (OpenAI-compatible endpoint, env-configurable; currently pointed at OpenAI `gpt-4o-mini`). End-of-session hype scoring + summary uses OpenAI structured outputs (`response_format` JSON schema) via `OPENAI_*` — minimax's OpenAI-compatible endpoint does not support JSON-schema response formats, so a real OpenAI model handles scoring (consistent with "OpenAI for summarization" below). Structured output uses the provider's JSON-schema API and tool/function calling — never prompt-and-pray.
- **Moss:** a per-user knowledge index `user-knowledge-<userId>` is (re)built from the saved profile and queried by the agent's `recall_background` tool; the live transcript streams into a Moss session index that is pushed to the cloud on call end.
- **Frontend ↔ agent:** SvelteKit `/api/token` mints a LiveKit token with explicit agent dispatch; the agent fires a `super_hype` RPC to the browser to trigger the celebration UI.
- **SDKs used:** `@livekit/agents` (Node), `livekit-client`, `livekit-server-sdk` + `@livekit/protocol`, `@moss-dev/moss` (Node SDK), `@supabase/ssr` + `@supabase/supabase-js`, `openai`.
- **Status:** Phases 0–7 implemented and verified locally end-to-end — Supabase auth + RLS, profile ingestion (Unsiloed résumé parse + GitHub), voice worker registered with LiveKit Cloud, Moss retrieval, OpenAI scoring, history + public share card.
- **Deployment:** The agent ships to **LiveKit Cloud Agents** via the root `Dockerfile` (monorepo build context; `node:22-trixie-slim` base — bookworm's glibc 2.36 is too old for the Moss native binding, which needs `GLIBC_2.38`; runs via `tsx`). Image verified to build + import all native bindings; `lk agent create` deploy steps + secrets are in `SETUP.md`. The web app (`@sveltejs/adapter-node`) deploys separately to any Node host (DigitalOcean via `doctl`, or Vercel via `adapter-vercel`).

## Documentation

- LiveKit
  - [Documentation](https://docs.livekit.io)
  - [CLI Documentation](https://docs.livekit.io/intro/basics/cli/)
  - LiveKit open source repo: [https://github.com/livekit/livekit](https://github.com/livekit/livekit)
  - [Resources for this hackathon](https://www.livekit.info/conversational-ai-hackathon)
  - A skill should already be setup in this project for coding agents (e.g. Claude Code) to use
  - Use case (AI-generated summary from docs)  
     LiveKit would power the realtime voice experience and agent orchestration in Pep Talk AI.

    Voice agent sessions: Use LiveKit Agents to run your hype agent with low-latency speech, turn detection, and interruption handling, similar to OpenAI’s voice mode. See the Voice AI quickstart.

    STT–LLM–TTS or Realtime models: You can choose a chained pipeline (STT → LLM → TTS) or a single speech-to-speech realtime model depending on how expressive you want the hype experience to be. This is explained in the AI models section.

    Frontend connection: Your Svelte app connects to a LiveKit room for mic input and audio playback, while your SvelteKit backend runs the agent server.

    Session history & scoring: Store transcripts and hype scores in Supabase; LiveKit provides the live media + conversation stream.

  - Realtime Python SDK (RTC): [https://docs.livekit.io/reference/python/livekit/rtc/index.html](https://docs.livekit.io/reference/python/livekit/rtc/index.html)
  - Server API (Python): [https://docs.livekit.io/reference/python/livekit/api/](https://docs.livekit.io/reference/python/livekit/api/)
  - Agents SDK (Python): [https://docs.livekit.io/reference/python/livekit/agents/](https://docs.livekit.io/reference/python/livekit/agents/)
  - Realtime Python SDK (RTC): [https://github.com/livekit/python-sdks](https://github.com/livekit/python-sdks)
  - Server API SDK (Python): [https://github.com/livekit/python-sdks](https://github.com/livekit/python-sdks)  
     (the same repo contains both `livekit-rtc` and `livekit-api` packages)
  - Agents SDK (Python): [https://github.com/livekit/agents](https://github.com/livekit/agents)

- Moss
  - [Documentation](https://docs.moss.dev/docs) and [repo](https://github.com/usemoss/moss)
    - Overview & API reference: [/docs/reference/python/api](https://docs.moss.dev/docs/reference/python/api)
    - Sessions: [/docs/reference/python/sessions](https://docs.moss.dev/docs/reference/python/sessions)
  - Example project using **LiveKit and Moss together**: [https://github.com/livekit-examples/moss-hacker-starter](https://github.com/livekit-examples/moss-hacker-starter)
  - Documentation index for **coding agents** (Claude Code should read this): [https://docs.moss.dev/llms.txt](https://docs.moss.dev/llms.txt)
  - An MCP server is configured in the project for coding agents to interact with Moss and its docs
  - Use case (AI-generated summary from docs)  
    Here's how Moss fits into your Pep Talk AI project:

    ***

    ### 1. Per-User Knowledge Index (LinkedIn, GitHub, Resume)

    When a user saves their profile data, use Moss's **`addDocs` / `add_docs`** to build a persistent cloud index per user. Each user gets their own named index storing their resume/links as searchable documents. This gives the voice agent long-term context about who they're hyping up.

    **LinkedIn handling (important):** LinkedIn content is **not** scraped from a URL. LinkedIn blocks server-side scraping (login wall), and the URL-based data APIs (Proxycurl, etc.) are paid and legally fraught — LinkedIn sued Proxycurl in Jan 2026 and it shut down mid-2026. Because a bare URL gave Pep nothing useful, the **LinkedIn URL field was removed**; LinkedIn is now ingested **only** via a **dedicated LinkedIn PDF upload field**: the user exports their profile via LinkedIn's **More → Save to PDF**, uploads it, and Unsiloed parses it (same pipeline as résumé) into the `# LinkedIn` section of `profile_text`. The PDF path is stored in `profiles.linkedin_pdf_path` (mirrors `resume_path`); the parsed text lives in `profile_json.linkedinText`. The UI documents the export steps inline. The legacy `profiles.linkedin_url` column is retained but no longer written. Adding paste-the-URL ingestion would mean integrating a paid LinkedIn data API (e.g. People Data Labs, Bright Data) — deferred pending product/cost decision.

    ### 2. Voice Agent (The Hype Agent)

    Use the **Moss Voice Agent SDK** (`moss-voice-agent-manager`) hosted on your SvelteKit backend. It handles STT, LLM, and TTS automatically. You can define `@llm.function_tool` decorated tools — perfect for your **"super hype"** trigger that fires the UI effect when the agent detects a big boost moment.

    ### 3. Live Session Indexing (Transcript)

    During each call, use a **Moss Session** to index transcript turns in real time (sub-10ms, in-memory). When the session ends, call `push_index()` to persist it to the cloud under a session ID — this is what powers your **past sessions review** with transcripts.

    ### 4. Hype Score & Highlights (Past Sessions)

    Since transcripts are pushed as named cloud indexes, you can query them later to extract highlights for the **public hype card** share feature.

    ***

Relevant docs:

```suggestions
(Voice Agents)[/docs/voice-agents/voice-agents]
(Sessions)[/docs/integrate/sessions]
(Real-Time Local Indexing)[/docs/build/real-time-local-indexing]
```

    ```suggestions
    (LiveKit Integration Guide)[/docs/integrations/livekit]
    (Real-time Local Indexing)[/docs/build/real-time-local-indexing]
    (Voice Agents)[/docs/voice-agents/voice-agents]
    ```
    * [Real-time Local Indexing](https://docs.moss.dev/docs/build/real-time-local-indexing)
    * [Indexing Data](https://docs.moss.dev/docs/integrate/indexing-data)
    * [Quickstart](https://docs.moss.dev/docs/start/quickstart)

- OpenAI
  - Assume you know **nothing** about the current state of these APIs, models, and their capabilities, because it is not reflected in Claude Code’s training data
  - General [documentation](https://developers.openai.com/api/docs)
  - [Structured outputs API](https://developers.openai.com/api/docs/guides/structured-outputs)
  - [Python SDK](https://github.com/openai/openai-python)
  - We will use OpenAI models for summarization, but **not** for voice, embeddings, or other purposes.
  - Use minimax models exclusively (which is openai compatible), make then configurable in env default to M2.7
- Claude Code references
  - .mcp.json docs: [https://code.claude.com/docs/en/mcp](https://code.claude.com/docs/en/mcp) (use if adding more MCPs to the project for developer use)

- Unsiloed
  - General [docuementation](https://www.unsiloed.ai/docs)
  - API Reference [documentation](https://docs.unsiloed.ai/api-reference/parser/parse-document)
  - Use cases
    - For parsing unstructered documents like resume, linkedin, github

- STT and TTS via **LiveKit Inference**
  - The agent uses `inference.STT(model="deepgram/nova-3")` and `inference.TTS(model="cartesia/sonic-3")` — both proxied through the LiveKit API key, so no separate Deepgram or Cartesia accounts are required.
  - Docs: https://docs.livekit.io/agents/integrations/stt/ and https://docs.livekit.io/agents/integrations/tts/

- [DigitalOcean CLI (`doctl`) docs](https://docs.digitalocean.com/reference/doctl/) and [repo](https://github.com/digitalocean/doctl)
