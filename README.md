# KinFlow — AI Family Load-Balancing & Harmony Web App

**KinFlow** is a mobile-first, PWA-ready web application that acts as an empathetic air-traffic controller for household chores, baby care, errands, and invisible mental-load tasks. Instead of competitive chore scoreboards, KinFlow uses **invisible weighted effort points**, a **10-second daily battery & mood check-in**, and a **rolling 14-day fairness window** to gently match tasks to energy and protect against burnout.

## Features
- **60-Second Frictionless Onboarding:** Choose from pre-built templates (*Newborn / Infant Household*, *Busy Working Couple*, *Multi-Generational Home*) with 15–17 starter tasks (including invisible mental-load items) and a quick Skill & Preference Matrix (*Enjoy / Don't Mind / Drain Me*).
- **10-Second Daily Battery & Mood Check-In:** Energy slider (10–100%), 4 mood states (*Energized, Steady, Tired, Overwhelmed*), and free time pockets (*15m, 30m, 1hr, 2hr+*). Submitting immediately rebalances the household.
- **AI Load-Balancing Engine (`src/lib/ai-balancer.ts`):**
  - **1.8× Dynamic Effort Multiplier** when energy `< 35%` or mood is `overwhelmed` to protect against burnout.
  - **Strict Time Fit** (`estimatedMinutes <= availableMinutes`).
  - **Skill & Preference Affinity** boost.
  - **Rolling 14-Day Equity** (kept completely invisible as raw scores).
  - **Rest & Essentials Mode:** When everyone is exhausted, automatically defers `flexible` tasks and surfaces only essential `now` tasks.
  - Works seamlessly without an API key via a deterministic engine, and optionally enhances rationales & NLP parsing when `OPENAI_API_KEY` is configured.
- **Zero-Guilt Collaboration Mechanics:**
  - **Mercy Button (`Not today / Pass`):** Silently softens daily capacity without blame, defers `flexible` tasks, or routes essential tasks to another member with a **Bonus Appreciation** badge.
  - **Natural Language Quick-Add (Voice/Text Bar):** Splits messy brain-dumps like *"We're almost out of formula, need to wash bottles, and pay the water bill"* into structured tasks with invisible-labor tags and automatic routing.
  - **Co-Op Sprint Mode ("15-Min Household Reset"):** Parallel micro-tasks with a shared live countdown timer and celebratory team finish.
  - **Private Micro-Gratitude Nudges:** Surfaces a private 1-tap thank-you prompt to other household members when someone carries >65% of weighted effort over a 3-day stretch.
- **Demo Mode Persona Switcher:** Switch between family members in the sticky top bar to watch the AI rebalance in real time.

## Quick Start

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Commands
- `npm test` — Run unit tests for `ai-balancer.ts` and `nlp-parser.ts`
- `npm run build` — Generate Prisma client and build Next.js production bundle
- `npm run db:reset` — Reset SQLite database and re-seed demo household

## Modular Storage Architecture
Data access flows through the storage-agnostic `KinFlowRepository` interface (`src/lib/storage/repository.ts`), implemented locally with SQLite + Prisma ORM (`src/lib/storage/prisma-repository.ts`) and ready to swap with a Supabase/PostgreSQL adapter in `src/lib/storage/index.ts`.
