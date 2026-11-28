<div align="center">
  <img src="public/logo.svg" alt="Choddobeshi" width="180" />

  # Choddobeshi

  A real-time, online social-deduction word game. Everyone shares a secret word,
  except the impostors. Give one-word clues, discuss, and vote out the odd ones before
  they blend in.

  **Live:** https://choddobeshi.onrender.com
</div>

---

## Contents

- [What it is](#what-it-is)
- [Features](#features)
- [Game modes and roles](#game-modes-and-roles)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Database and content (optional)](#database-and-content-optional)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [How it works](#how-it-works)
- [Realtime events](#realtime-events)
- [Testing](#testing)
- [Deployment](#deployment)
- [Documentation](#documentation)

## What it is

Choddobeshi is a party game for 4 to 12 players (best with 6 to 8). Most players
are **Civilians** who share the same secret word. Hidden among them are impostors who
got a similar word, no word at all, or an odd question. Over a few rounds of one-word
clues, discussion, and voting, the group tries to catch the impostors while the
impostors try to survive and blend in.

The whole game runs on one Node process: the Next.js site and the authoritative
Socket.IO game server share a single port. The server is the only source of truth,
so secret words and roles never reach a browser that should not have them.

## Features

- **Two game modes:** Classic (secret word plus hidden roles) and Questions (everyone
  answers prompts; the imposter got a sneaky different one).
- **Five roles:** Civilian, Doppelganger, Chameleon, plus optional Jester (wins if
  voted out) and Detective (one peek).
- **Single device, offline pass-and-play** at `/local`: one phone passed around the
  group, no server or account needed.
- **Bots** to fill short rooms at three skill levels, so one person can play solo.
- **Scripted tutorials** on the landing page (Classic, Questions, Chameleon).
- **Rooms and reconnection:** 4-letter join codes, shareable links, QR codes, and
  reconnect after a locked phone or refresh.
- **Host controls:** mode, word pack, difficulty, role counts, timers, scoring, plus
  kick, ban, mute, skip, and emergency meetings.
- **Accounts and progression (optional):** Supabase auth, per-role stats, levels,
  achievements, avatar frames and colours, friends, and a leaderboard.
- **Content from a database (optional):** word and question packs load from Supabase
  with the built-in JSON files as a fallback, so the game never waits on a query.
- **AI content (optional):** fresh word and question pairs generated via the Gemini
  API, with the preset packs as a fallback.
- **Chat, reactions, moderation, and a shareable end-of-game recap image.**
- **Installable PWA** with its own icon set.

## Game modes and roles

| Role | Gets | Knows their role? | Plays for |
|---|---|---|---|
| Civilian | The secret word | Only sees the word | Civilians |
| Doppelganger | A similar word | No, thinks they are a Civilian | Impostors |
| Chameleon | No word | Yes | Impostors |
| Jester (optional) | The civilian word | Yes | Wins alone if voted out |
| Detective (optional) | The civilian word, plus one peek | Yes | Civilians |

**Classic:** players take turns giving one word that hints at their secret word, then
discuss and vote. A caught impostor gets one last guess at the Civilians' word. The
Civilians win by catching every impostor; the impostors win by reaching parity or
outlasting the host's round limit (default 6).

**Questions:** nobody is told their role. Everyone answers short prompts out loud; the
imposter secretly received a different prompt. A single vote decides the game.

Full rules live in the in-app [How to play](src/app/how-to-play/page.tsx) screen and in
[GAME_DESIGN.md](GAME_DESIGN.md).

## Tech stack

| Layer | Choice |
|---|---|
| Language | TypeScript |
| Framework | Next.js 15 (App Router), React 19 |
| Realtime | Socket.IO 4 (server and client) |
| Server | Custom Node server (`server.ts`), run with `tsx` |
| Styling | Tailwind CSS 3 |
| Validation | Zod |
| Persistence (optional) | Supabase (Postgres, Auth) |
| AI content (optional) | Google Gemini REST API |
| Tests | Vitest |

Supabase and Gemini are both optional. With no keys configured, the game runs fully
in memory using the built-in word and question packs; accounts, stats, saved content,
and AI generation are simply disabled.

## Quick start

**Prerequisites:** Node.js 18.18+ (Node 20+ recommended) and npm.

```bash
npm install
npm run dev            # http://localhost:3000
```

To test multiplayer locally, open several browser profiles or incognito windows (tabs
in the same profile share one player id). On a phone over the same Wi-Fi, open
`http://<your-computer-ip>:3000`.

Production build:

```bash
npm run build
npm start              # serves the built app on $PORT (default 3000)
```

## Configuration

All environment variables are optional. Put them in `.env.local` (git-ignored).

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | Port to listen on | `3000` |
| `BIND_HOST` | Network interface to bind | `0.0.0.0` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (enables persistence) | - |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/publishable key (browser auth) | - |
| `SUPABASE_SECRET_KEY` | Supabase service key (server-side writes) | - |
| `GEMINI_API_KEY` | Google Gemini key (enables AI content and smarter bots) | - |

Never commit `.env.local` or real keys.

## Database and content (optional)

To enable accounts, stats, saved rooms, and database-backed content, create a Supabase
project and set the three Supabase variables above, then apply the SQL schema:

- `supabase/schema.sql` - base tables, then `migrations_v2.sql`, `migrations_v3.sql`,
  and `migrations_v4.sql` in order.

Tables used: `rooms`, `profiles`, `player_stats`, `user_achievements`, `friendships`,
`reports`, `word_packs`, `word_pairs`, `question_pairs`, `pair_stats`. Friend and stat
writes go through the `add_friend_by_code`, `remove_friend`, `record_result`, and
`record_pair` RPCs.

Seed the built-in words and questions into the database (insert-only, safe to repeat):

```bash
npm run seed
```

Rooms are snapshotted to the `rooms` table while games are in progress, so a server
restart can restore games that were live, instead of ending them.

## Scripts

| Script | Does |
|---|---|
| `npm run dev` | Start Next.js + Socket.IO in development |
| `npm run build` | Build the Next.js app |
| `npm start` | Run the production server |
| `npm test` | Run the Vitest unit tests |
| `npm run seed` | Import built-in content into Supabase |

## Project structure

```
Choddobeshi/
  server.ts                 # custom server: Next.js + Socket.IO on one port
  public/                   # logo, PWA icons, manifest
  scripts/seed-content.ts   # seed words/questions into Supabase
  supabase/                 # SQL schema and migrations
  src/
    app/                    # Next.js routes (UI)
      page.tsx              # home: name, create/join, demos, offline link
      room/[code]/          # lobby + full game, one page switched by phase
      local/                # offline pass-and-play (client only)
      how-to-play/ profile/ leaderboard/ friends/ contribute/
      api/submit/           # content-suggestion endpoint
    components/             # UI and per-phase screens
    lib/                    # browser socket client, supabase client, helpers
      local/words.ts        # offline word packs (bundled JSON)
    shared/                 # types and Zod schemas used by both sides
    server/                 # authoritative game server
      rooms.ts              # create/join/reconnect, socket handlers
      game/                 # engine, roles, votes, guess, view, bots
      words/*.json          # built-in word and question packs
      ai.ts content.ts persistence.ts supabase.ts moderation.ts
```

**Boundary:** pages and components must not import server modules that touch secrets,
the database, or word packs, or those lists would end up in the browser bundle. The
offline mode is the one deliberate exception: it reuses only pure, data-free helpers
(`roles.ts`, `guess.ts`) and its own bundled word list in `src/lib/local/words.ts`.

## How it works

- The server assigns roles and words, runs phase timers with `setTimeout`, counts
  votes, and checks guesses. Clients only send intents and render the state they are
  given.
- Each client receives a **personalized view** (`src/server/game/view.ts`): a player
  never receives another player's word or role. Secrets are only revealed at game over.
  This is the core anti-cheat rule - a secret that is never sent cannot be found in
  DevTools.
- Every phase stores `phaseEndsAt` so clients can show a countdown, while the server
  owns the actual timer.
- Each player has a stable id in `localStorage`, so a refresh or a reconnect rejoins
  the same seat. Messages from clients are validated with Zod and rate-limited.

## Realtime events

Client to server: `room:create`, `room:join`, `room:settings`, `game:start`,
`clue:submit`, `answer:submit`, `answer:skip`, `turn:skip`, `discussion:skip`,
`vote:cast`, `guess:submit`, `guess:accept`, `meeting:call`, `detective:peek`,
`ready:set`, `bot:add`, `bot:remove`, `player:kick`, `player:ban`, `player:mute`,
`player:report`, `react`, `chat:send`, `game:again`, `room:close`.

Server to client: `state` (personalized view, after every change), `error`, `chat`,
`reaction`, `notice`, `room:created`, `kicked`, `closed`.

## Testing

```bash
npm test
```

The game engine is written as pure functions (room plus action in, new room out), so
the Vitest suite covers role counts, turn order, vote tallies (ties, skip majority,
missing votes), guess matching, win conditions, clue validation, and the bot lobby
logic, all without a browser or a socket.

## Deployment

The app needs a platform that runs a **long-lived Node process**, because it holds live
WebSocket connections, keeps rooms in memory, and runs phase timers. It is deployed on
**Render** at https://choddobeshi.onrender.com.

- Build command: `npm run build`
- Start command: `npm start`
- The server reads `PORT` and binds `0.0.0.0` by default, so hosted platforms can reach it.

**Run a single instance.** Rooms live in server memory; with two or more instances,
players in one room could land on different copies. If Supabase is configured, live
rooms are snapshotted and restored across restarts, which softens (but does not remove)
this constraint. For horizontal scaling you would add the Socket.IO Redis adapter.

This setup does **not** work on Vercel, which runs server code as short-lived functions
that cannot hold WebSockets, room memory, or timers. Render, Railway, and Fly.io all work.

## Documentation

- [GAME_DESIGN.md](GAME_DESIGN.md) - the full design spec: rules, state machine, data
  model, fairness, and the player rulebook.
- In-app [How to play](src/app/how-to-play/page.tsx) and the interactive tutorials on
  the home page.
