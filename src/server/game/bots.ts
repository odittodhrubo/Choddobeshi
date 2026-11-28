import type { Server } from "socket.io";
import type { BotSkill, Player, Room } from "../../shared/types";
import { teamOf } from "../../shared/types";
import { botClue, botAnswer } from "../ai";
import { getPack } from "../content";
import { shuffle } from "./roles";
import { normalize } from "./guess";
import {
  setReady,
  submitClue,
  submitAnswer,
  castVote,
  submitGuess,
  validateClue,
} from "./engine";

const BOT_NAMES = ["Botu", "Dibbo", "Mimu", "Rafa", "Nila", "Juno", "Taro", "Pico", "Zara", "Momo", "Lulu"];
const GENERIC = [
  "thing", "place", "home", "water", "light", "music", "color", "food", "animal", "city",
  "river", "game", "story", "night", "money", "school", "work", "party", "phone", "road",
  "tree", "star", "fire", "book", "cloud", "ocean", "bird", "stone", "wind", "dream",
];

const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

// ---- Lobby management -----------------------------------------------------

export function addBot(room: Room, skill: BotSkill): string | null {
  if (room.phase !== "LOBBY") return "Add bots in the lobby";
  if (room.players.length >= 12) return "Room is full";
  const used = new Set(room.players.map((p) => p.name.toLowerCase()));
  const name = BOT_NAMES.find((n) => !used.has(n.toLowerCase())) ?? `Bot ${room.players.length + 1}`;
  room.players.push({
    id: `bot-${Math.random().toString(36).slice(2, 10)}`,
    socketId: null,
    name,
    isHost: false,
    connected: true,
    alive: true,
    userId: null,
    isBot: true,
    skill,
  });
  return null;
}

export function removeBot(room: Room, id: string): string | null {
  if (room.phase !== "LOBBY") return "Remove bots in the lobby";
  const p = room.players.find((x) => x.id === id);
  if (!p || !p.isBot) return "Not a bot";
  room.players = room.players.filter((x) => x.id !== id);
  return null;
}

// ---- Phase driver ---------------------------------------------------------

/** Human-like reaction delay (ms), per skill, staggered by position. */
const SPEED: Record<BotSkill, [number, number]> = {
  easy: [1600, 2800],
  medium: [1000, 2000],
  hard: [700, 1500],
};
function delay(b: Player, i: number): number {
  const [lo, hi] = SPEED[b.skill ?? "medium"];
  return lo + Math.random() * (hi - lo) + i * 450;
}

function later(ms: number, fn: () => void | Promise<void>): void {
  setTimeout(() => {
    try {
      void Promise.resolve(fn()).catch(() => {});
    } catch {
      // a stale action on a changed phase is a guarded no-op; ignore
    }
  }, ms);
}

/** Called on every phase entry. Schedules the moves the bots owe this phase. */
export function scheduleBots(io: Server, room: Room): void {
  const bots = room.players.filter((p) => p.isBot);
  if (!bots.length) return;

  switch (room.phase) {
    case "ROLE_REVEAL":
      bots.forEach((b, i) => later(400 + i * 250, () => void setReady(io, room, b.id)));
      break;
    case "ANSWER":
      bots.filter((b) => b.alive).forEach((b, i) => later(delay(b, i), () => botAnswerMove(io, room, b)));
      break;
    case "CLUES": {
      const speakerId = room.turnOrder[room.turnIndex];
      const b = bots.find((x) => x.id === speakerId && x.alive);
      if (b) later(delay(b, 0), () => botClueMove(io, room, b));
      break;
    }
    case "VOTING":
      bots.filter((b) => b.alive).forEach((b, i) => later(delay(b, i), () => botVoteMove(io, room, b)));
      break;
    case "LAST_GUESS": {
      const b = bots.find((x) => x.id === room.guesserId && x.alive);
      if (b) later(delay(b, 0), () => botGuessMove(io, room, b));
      break;
    }
  }
}

// ---- Moves ----------------------------------------------------------------

async function botClueMove(io: Server, room: Room, b: Player): Promise<void> {
  if (room.phase !== "CLUES" || room.turnOrder[room.turnIndex] !== b.id) return;
  const used = room.clues.map((c) => c.text);
  let text = await botClue(b.word ?? null, used, b.skill ?? "medium");
  if (!text || validateClue(room, b, text)) text = offlineWord(room, b, used);
  if (text) submitClue(io, room, b.id, text);
}

async function botAnswerMove(io: Server, room: Room, b: Player): Promise<void> {
  if (room.phase !== "ANSWER" || b.id in room.answers) return;
  const used = [...room.answerHistory, room.answers].flatMap((r) => Object.values(r));
  let text = await botAnswer(b.word ?? "", used, b.skill ?? "medium");
  const taken = (t: string) => used.some((a) => normalize(a) === normalize(t));
  if (!text || taken(text)) {
    const u = new Set(used.map(normalize));
    text = shuffle(GENERIC).find((w) => !u.has(normalize(w))) ?? `Bot ${Math.floor(Math.random() * 9999)}`;
  }
  submitAnswer(io, room, b.id, text);
}

// Shortcut: practice bots peek hidden roles to vote/guess. A skill-scaled chance
// of the "right" move gives the three skills a clearly different feel offline,
// with no semantic model needed. Upgrade to clue-based reasoning if bots ever
// play against each other competitively rather than filling a casual room.
const ACCURACY: Record<BotSkill, number> = { easy: 0.2, medium: 0.5, hard: 0.85 };

function botVoteMove(io: Server, room: Room, b: Player): void {
  if (room.phase !== "VOTING" || b.id in room.votes) return;
  const alive = room.players.filter((p) => p.alive && p.id !== b.id);
  if (!alive.length) return;
  const p = ACCURACY[b.skill ?? "medium"];
  const smart = Math.random() < p;

  let target: Player;
  if (teamOf(b.role) === "impostors") {
    const civs = alive.filter((x) => teamOf(x.role) === "civilians");
    target = smart && civs.length ? pick(civs) : bandwagon(room, alive);
  } else {
    const imps = alive.filter((x) => teamOf(x.role) === "impostors");
    target = smart && imps.length ? pick(imps) : bandwagon(room, alive);
  }
  castVote(io, room, b.id, target.id);
}

function botGuessMove(io: Server, room: Room, b: Player): void {
  if (room.phase !== "LAST_GUESS" || room.guesserId !== b.id) return;
  const smart = Math.random() < ACCURACY[b.skill ?? "medium"];
  const guess = smart
    ? room.civilianWord
    : room.clues.map((c) => c.text).find((t) => t && t !== "skipped") ?? room.civilianWord;
  submitGuess(io, room, b.id, guess);
}

// ---- Offline fallbacks ----------------------------------------------------

/** A valid, unused single-word clue when the AI is unavailable. */
function offlineWord(room: Room, b: Player, used: string[]): string | null {
  const pack = getPack(room.settings.wordPack);
  const vocab = pack ? pack.pairs.flatMap((pr) => [pr.civilian, pr.doppelganger]) : [];
  const pool = shuffle([...vocab, ...GENERIC]).filter((w) => w && !w.includes(" "));
  for (const w of pool) if (!validateClue(room, b, w)) return w;
  return null;
}

/** Follow the current vote leader, else pick at random. */
function bandwagon(room: Room, alive: Player[]): Player {
  const counts: Record<string, number> = {};
  for (const v of Object.values(room.votes)) counts[v] = (counts[v] ?? 0) + 1;
  const led = alive.filter((x) => counts[x.id]).sort((a, b) => counts[b.id] - counts[a.id]);
  if (led.length && Math.random() < 0.6) return led[0];
  return pick(alive);
}
