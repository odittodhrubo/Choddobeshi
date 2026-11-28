// Offline word packs for pass-and-play. Bundles the built-in JSON directly, so
// no server, database or socket is involved. Mirrors pickPair's swap logic.

import en from "../../server/words/en.json";
import food from "../../server/words/food.json";
import movies from "../../server/words/movies.json";
import geography from "../../server/words/geography.json";
import bn from "../../server/words/bn.json";

export type Difficulty = "easy" | "medium" | "hard" | "mixed";
export interface LocalPair {
  civilian: string;
  doppelganger: string;
  aliases: string[];
  difficulty?: Difficulty;
}
export interface LocalPack {
  id: string;
  name: string;
  pairs: LocalPair[];
}

export const LOCAL_PACKS = [en, food, movies, geography, bn] as unknown as LocalPack[];

const keyOf = (packId: string, p: LocalPair) => `${packId}:${p.civilian}|${p.doppelganger}`;

/** Pick an unused pair from a pack and randomly swap which word is the civilian word. */
export function pickLocalPair(
  packId: string,
  used: string[],
  difficulty: Difficulty = "mixed",
): { pair: LocalPair; key: string } {
  const pack = LOCAL_PACKS.find((p) => p.id === packId) ?? LOCAL_PACKS[0];
  const matches = (p: LocalPair) => difficulty === "mixed" || (p.difficulty ?? "medium") === difficulty;
  const unused = pack.pairs.filter((p) => !used.includes(keyOf(pack.id, p)) && matches(p));
  const sameDiff = pack.pairs.filter(matches);
  const pool = unused.length ? unused : sameDiff.length ? sameDiff : pack.pairs;
  const raw = pool[Math.floor(Math.random() * pool.length)];
  const swap = Math.random() < 0.5;
  const pair: LocalPair = swap
    ? { civilian: raw.doppelganger, doppelganger: raw.civilian, aliases: [] }
    : { civilian: raw.civilian, doppelganger: raw.doppelganger, aliases: raw.aliases ?? [] };
  return { pair, key: keyOf(pack.id, raw) };
}
