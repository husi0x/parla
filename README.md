<div align="center">

<img src="public/pbanner.png" alt="Parla" width="1600" height="600" />

# Parla

**Self-hosted personal language learning system for English & Español**

Structured CEFR A0–C1 curriculum · Adaptive 6-skill placement · AI-generated lessons · Speaking & Shadowing · FSRS spaced repetition · Mobile PWA

[![Next.js](https://img.shields.io/badge/Next.js-15-0f172a?style=flat-square)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-336791?style=flat-square)](https://www.postgresql.org/)
[![FSRS](https://img.shields.io/badge/SRS-ts--fsrs-10b981?style=flat-square)](https://github.com/open-spaced-repetition/ts-fsrs)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748b?style=flat-square)](LICENSE)

</div>

---

## Why Parla?

Parla is built as a real, calm educational system rather than a generic AI chat wrapper or gamified streak app. It is designed for learners who want a **structured CEFR progression** tailored to their actual skill profile — for example, bridging the gap between strong passive reading and confident spoken fluency, or starting a new language from scratch with an honest diagnostic test.

### Core Capabilities

- **Invite-Only Multi-User Platform** — Independent user accounts, secure HttpOnly DB sessions (`bcryptjs`), and isolated progress per user and per language (`EN` / `ES`).
- **Adaptive 6-Skill Placement Test (`/placement`)** — Separate CEFR assessment (`A0–C1`) for **Grammar, Vocabulary, Reading, Listening, Writing, and Speaking**. Speaking is never graded from typed text: if no microphone is used, it is honestly marked `UNASSESSED`.
- **Structured CEFR A0–C1 Curriculum (`/path`)** — Deterministic levels, units, and lessons for both **English** and **Español**, each with clear objectives, grammar focus, target vocabulary, prerequisites, and mastery thresholds.
- **AI Lesson Engine** — Generates structured, Zod-validated lessons inside the curriculum using any OpenAI-compatible API (DeepSeek, OpenAI, local LLMs), personalized to each learner's skill profile, error history, weak vocabulary, and tutor memory, and cached in PostgreSQL.
- **9 Interactive Exercise Types** — Multiple choice, fill-in-the-blank, sentence building, translation, listening comprehension, reading comprehension, writing, speaking, and mini-dialogues — with clear error explanations in Russian.
- **Speaking & Shadowing Studio (`/speaking`)** — Roleplay dialogues with AI coaching (voice input + TTS playback + Russian error breakdowns) and a **Shadowing** mode using browser `MediaRecorder` for honest A/B self-comparison against native phrasing.
- **Listening Comprehension (`/listening`)** — Natural spoken clips with adjustable playback speed (`0.75x / 1.0x / 1.15x`), toggleable transcripts, connected-speech notes, and on-demand clip generation.
- **FSRS Vocabulary & Memory (`/vocabulary`)** — Powered by [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs) with automatic vocabulary mining from lessons and dialogues, collocations, error log, and persistent tutor memory.
- **PWA-Ready** — Responsive desktop sidebar + mobile bottom navigation, installable on iOS/Android.

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js App Router + PWA<br/>(Dashboard, Path, Lessons, Speaking, Listening, FSRS)"]
    API["Next.js Route Handlers<br/>(Auth, Placement, Curriculum, AI, FSRS)"]
    DB[("PostgreSQL 17<br/>+ Prisma ORM")]
    LLM["OpenAI-Compatible LLM<br/>(DeepSeek / BYOK)"]
    Speech["Browser Web Speech API<br/>+ MediaRecorder (Zero-Cost)"]

    UI <--> API
    UI <--> Speech
    API <--> DB
    API <--> LLM
```

For full domain modeling and design notes, see [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`RESEARCH.md`](RESEARCH.md).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Database | PostgreSQL 17 + Prisma ORM |
| Spaced Repetition | `ts-fsrs` (FSRS) |
| AI Integration | OpenAI SDK (compatible with DeepSeek / custom endpoints) + `zod` validation |
| Speech | Web Speech API (`SpeechRecognition`, `SpeechSynthesis`) + `MediaRecorder` |
| Deployment | Docker Compose + Caddy (automatic HTTPS) + daily `pg_dump` backups |

---

## Quick Start (Local Development)

### 1. Clone & configure environment

```bash
git clone https://github.com/husi0x/parla.git
cd parla
cp .env.example .env
```

Edit `.env` and set your own `SESSION_SECRET` and OpenAI-compatible `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL`.

### 2. Start PostgreSQL & initialize database

```bash
docker compose -f docker-compose.dev.yml up -d
npm install
npx prisma generate
npx prisma db push
npm run db:seed
```

The seed script creates initial invite codes (`LINGO-USER-1`, `LINGO-USER-2`, `LINGO-FAMILY`). Additional invite codes can be generated anytime inside `/settings`.

### 3. Run the app

```bash
npm run dev
```

Open `http://localhost:3000/register` to create your account and start the adaptive placement test.

### 4. Run tests

```bash
npm test
```

---

## Production Deployment (Linux VPS with HTTPS)

Parla includes a production-ready `Dockerfile`, `docker-compose.yml`, Caddy reverse proxy with automatic Let's Encrypt TLS, and a PostgreSQL backup script.

1. Point your domain's DNS `A` record to your VPS IP (ports `80` and `443` open — **HTTPS is required** for browser microphone access on mobile and desktop).
2. Configure `.env` on the server:
   ```env
   POSTGRES_PASSWORD=strong-random-password
   SESSION_SECRET=64-char-hex-secret
   AI_BASE_URL=https://your-openai-compatible-endpoint/v1
   AI_API_KEY=your-api-key
   AI_MODEL=your-model
   AI_FAST_MODEL=your-fast-model
   DOMAIN=parla.example.com
   NEXT_PUBLIC_APP_URL=https://parla.example.com
   ```
3. Build and start:
   ```bash
   docker compose up -d --build
   docker compose exec app npx prisma db push
   docker compose exec app npm run db:seed
   ```
4. Schedule daily PostgreSQL backups (14-day retention):
   ```cron
   0 3 * * * cd /opt/parla && ./deploy/backup.sh >> /var/log/parla-backup.log 2>&1
   ```

---

## Security & Privacy

- Secrets are loaded exclusively from environment variables (`.env` is gitignored and never bundled into client code).
- Passwords are hashed with `bcryptjs` (cost 12); sessions are stored as HMAC-SHA256 hashes in PostgreSQL with `HttpOnly` and `SameSite=Lax` cookies (`Secure` enabled automatically on HTTPS).
- All API routes enforce strict per-user and per-language-profile data isolation.

## License

MIT — see [`LICENSE`](LICENSE).
