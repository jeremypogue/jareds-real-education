# AGENTS.md

Guide for any coding agent (Claude, ChatGPT/Codex, Copilot or another) or person picking up this repository.

## What this is

Forge: a desktop coding agent (Electron + React + TypeScript) that runs a local model through Ollama, with a provider seam for OpenAI (working) and Anthropic (stub). README.md covers setup, the agent loop, tools and the permission system.

## State as of 2026-12-01

- The app was built on the `forge-mvp` branch (commit cee689c, 2026-06-09). On 2026-12-01 it was pushed and `main` was made from it, together with one file that had never been committed, `forge_features_report.html`.
- `npm ci --ignore-scripts` then `npm run typecheck` passed on 2026-12-01. The app itself was not launched then.

## How to work here

- This repository is public. Never commit keys, tokens, `.env` files or anything personal.
- Before a pull request: `npm run typecheck`, and `npm run doctor` where Ollama is running. Branch from `main` and open a pull request into `main`.
- Every file and shell operation the app performs must stay inside the workspace folder the user picks; keep that rule when adding tools.
- Don't add GitHub Actions workflows: checks run locally.
