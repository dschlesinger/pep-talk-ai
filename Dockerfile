# syntax=docker/dockerfile:1

# LiveKit Cloud agent image for Pep Talk AI.
#
# This repo is a pnpm-workspace monorepo. The voice agent (apps/agent) runs via
# `tsx` and imports @pep/shared (packages/shared) as raw TypeScript, so rather
# than compiling to dist/ we install the agent's workspace subgraph and launch
# it with the existing `start` script (`tsx src/agent.ts start`).
#
# IMPORTANT: the Docker build context must be the REPO ROOT (the workspace
# root), not apps/agent — `lk agent create`/`deploy` is therefore run from the
# repo root. glibc base (Debian slim) is required; Alpine/musl is unsupported.
#
# We use Debian 13 "trixie" (glibc 2.41), NOT the default bookworm slim
# (glibc 2.36): the Moss native binding (@moss-dev/moss-core) requires
# GLIBC_2.38 and fails to load on bookworm.

ARG NODE_VERSION=22
FROM node:${NODE_VERSION}-trixie-slim AS base

# ca-certificates: TLS for fetching deps at build and calling HTTPS APIs at runtime.
RUN apt-get update -qq \
  && apt-get install --no-install-recommends -y ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Pin pnpm to match the repo's packageManager field (reproducible installs).
RUN npm install -g pnpm@11.5.2

# Run as a non-privileged user. HOME=/app so any plugin model cache (Silero VAD)
# is written under /app and owned by the runtime user.
ARG UID=10001
RUN useradd --uid ${UID} --create-home --home-dir /app --shell /usr/sbin/nologin appuser
WORKDIR /app
USER appuser
ENV HOME=/app

# 1) Copy workspace manifests first for cache-friendly dependency installs.
#    All package.json files are copied so `--frozen-lockfile` can validate the
#    lockfile; `--filter agent...` then limits what is actually installed.
COPY --chown=appuser:appuser pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY --chown=appuser:appuser packages/shared/package.json packages/shared/
COPY --chown=appuser:appuser apps/agent/package.json apps/agent/
COPY --chown=appuser:appuser apps/web/package.json apps/web/

# 2) Install only the agent and its workspace dependencies (pulls in @pep/shared).
#    Native build scripts (onnxruntime-node for the VAD) are allowlisted in
#    pnpm-workspace.yaml and run during install.
RUN pnpm install --frozen-lockfile --filter agent...

# 3) Copy the agent + shared source (web source is intentionally excluded).
COPY --chown=appuser:appuser packages/shared packages/shared
COPY --chown=appuser:appuser apps/agent apps/agent

# 4) Pre-download plugin model files (Silero VAD) at build time so containers
#    start quickly instead of fetching on first job. The livekit-agents CLI
#    discovers installed @livekit/agents-plugin-* packages without loading our
#    agent code (the package.json `download-files` script is deprecated for this).
RUN pnpm --filter agent exec livekit-agents download-files

ENV NODE_ENV=production

# Launch the worker in production mode. `start` connects to LiveKit and waits
# for dispatched jobs; tsx transpiles the TS at runtime and @pep/shared resolves
# through the pnpm workspace symlink. LiveKit Cloud injects LIVEKIT_* at runtime.
CMD ["pnpm", "--filter", "agent", "start"]
