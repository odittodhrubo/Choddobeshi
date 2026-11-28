"use client";

import Link from "next/link";
import { useState } from "react";
import { shuffle, defaultCounts } from "@/server/game/roles";
import { isCorrectGuess, normalize } from "@/server/game/guess";
import { LOCAL_PACKS, pickLocalPair, type Difficulty } from "@/lib/local/words";
import { Avatar } from "@/components/ui";

// Offline "pass and play": one phone shared by everyone in the room. No server,
// no socket. Secrets stay hidden by a cover screen between turns, so the device
// can be handed around safely. Classic mode (civilians + doppelganger/chameleon).

type Role = "civilian" | "doppelganger" | "chameleon";
type Phase = "setup" | "reveal" | "clues" | "vote" | "result" | "lastguess" | "over";
interface LP {
  id: string;
  name: string;
  role: Role;
  word: string | null;
  alive: boolean;
}

const MAX_ROUNDS = 6;
const isImpostor = (r: Role) => r !== "civilian";

function deal(names: string[], packId: string, diff: Difficulty, used: string[]) {
  const { pair, key } = pickLocalPair(packId, used, diff);
  const { d, c } = defaultCounts(names.length);
  const dealt = shuffle(names).map((name, i): LP => {
    const id = String(i);
    if (i < d) return { id, name, role: "doppelganger", word: pair.doppelganger, alive: true };
    if (i < d + c) return { id, name, role: "chameleon", word: null, alive: true };
    return { id, name, role: "civilian", word: pair.civilian, alive: true };
  });
  const order = shuffle(dealt);
  // The Chameleon never reveals first: with no word, going first gives them nothing.
  if (order[0]?.role === "chameleon") {
    const j = order.findIndex((p) => p.role !== "chameleon");
    if (j > 0) [order[0], order[j]] = [order[j], order[0]];
  }
  return { players: order, pair, key };
}

/** Eliminated id, or null on a tie / skip majority / no votes. */
function tally(votes: Record<string, string>): string | null {
  const counts: Record<string, number> = {};
  for (const t of Object.values(votes)) counts[t] = (counts[t] ?? 0) + 1;
  const vals = Object.values(counts);
  if (!vals.length) return null;
  const max = Math.max(...vals);
  const leaders = Object.keys(counts).filter((k) => counts[k] === max);
  if (leaders.length > 1 || leaders[0] === "skip") return null;
  return leaders[0];
}

function winnerOf(players: LP[], round: number): "civilians" | "impostors" | null {
  const alive = players.filter((p) => p.alive);
  const imp = alive.filter((p) => isImpostor(p.role)).length;
  const civ = alive.length - imp;
  if (imp === 0) return "civilians";
  if (imp >= civ) return "impostors";
  if (round >= MAX_ROUNDS) return "impostors";
  return null;
}

export default function LocalGame() {
  const [phase, setPhase] = useState<Phase>("setup");
  const [names, setNames] = useState<string[]>(["", "", "", ""]);
  const [packId, setPackId] = useState(LOCAL_PACKS[0].id);
  const [diff, setDiff] = useState<Difficulty>("mixed");

  const [players, setPlayers] = useState<LP[]>([]);
  const [civilianWord, setCivWord] = useState("");
  const [doppelWord, setDoppelWord] = useState("");
  const [aliases, setAliases] = useState<string[]>([]);
  const [used, setUsed] = useState<string[]>([]);
  const [round, setRound] = useState(1);

  const [idx, setIdx] = useState(0); // reveal / vote pointer
  const [gate, setGate] = useState(true); // cover screen between turns
  const [peeking, setPeeking] = useState(false);
  const [turnOrder, setTurnOrder] = useState<string[]>([]);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [vpick, setVpick] = useState<string>("");
  const [ejectedId, setEjectedId] = useState<string | null>(null);
  const [guess, setGuess] = useState("");
  const [result, setResult] = useState("");
  const [winner, setWinner] = useState<"civilians" | "impostors" | null>(null);

  const alive = players.filter((p) => p.alive);
  const voters = alive; // everyone alive votes
  const byId = (id: string) => players.find((p) => p.id === id);

  // ---- setup ----
  const validNames = names.map((n) => n.trim()).filter(Boolean);
  const canStart = validNames.length >= 3 && validNames.length <= 10
    && new Set(validNames.map((n) => n.toLowerCase())).size === validNames.length;

  function start(keepUsed: string[]) {
    const { players: ps, pair, key } = deal(validNames, packId, diff, keepUsed);
    setPlayers(ps);
    setCivWord(pair.civilian);
    setDoppelWord(pair.doppelganger);
    setAliases(pair.aliases ?? []);
    setUsed([...keepUsed, key]);
    setRound(1);
    setIdx(0);
    setGate(true);
    setPeeking(false);
    setEjectedId(null);
    setWinner(null);
    setPhase("reveal");
  }

  // ---- round flow ----
  function beginClues(ps: LP[]) {
    const order = shuffle(ps.filter((p) => p.alive));
    // Chameleon never clues first in round 1 (nothing to go on yet).
    if (order[0]?.role === "chameleon") {
      const j = order.findIndex((p) => p.role !== "chameleon");
      if (j > 0) [order[0], order[j]] = [order[j], order[0]];
    }
    setTurnOrder(order.map((p) => p.id));
    setPhase("clues");
  }
  function beginVote() {
    setVotes({});
    setIdx(0);
    setGate(true);
    setVpick("");
    setPhase("vote");
  }
  function endMatch() {
    if (!confirm("End this match and reveal everyone's role?")) return;
    setWinner(null);
    setResult("Match ended.");
    setPeeking(false);
    setPhase("over");
  }
  function afterEject(ps: LP[], ejId: string | null, r: number) {
    const w = winnerOf(ps, r);
    if (w) {
      setWinner(w);
      setResult(w === "civilians" ? "Civilians win - every impostor is out!" : "Impostors win!");
      setPhase("over");
    } else {
      const nr = r + 1;
      setRound(nr);
      beginClues(ps);
    }
  }
  // ---- render ----
  if (phase === "setup") {
    return (
      <Shell>
        <h1 className="font-display text-3xl font-bold">Offline game</h1>
        <p className="text-sm text-muted">
          One phone, passed around the group. Add everyone&apos;s name, then hand the device to each
          player in turn to see their secret.
        </p>

        <section className="card flex flex-col gap-2">
          <h2 className="font-display font-semibold">Players (3–10)</h2>
          {names.map((n, i) => (
            <div key={i} className="flex gap-2">
              <input
                className="input"
                maxLength={16}
                placeholder={`Player ${i + 1}`}
                value={n}
                onChange={(e) => setNames((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
              />
              {names.length > 3 && (
                <button
                  className="btn-ghost shrink-0 px-3"
                  aria-label={`Remove player ${i + 1}`}
                  onClick={() => setNames((a) => a.filter((_, j) => j !== i))}
                >
                  −
                </button>
              )}
            </div>
          ))}
          {names.length < 10 && (
            <button className="btn-ghost" onClick={() => setNames((a) => [...a, ""])}>
              + Add player
            </button>
          )}
        </section>

        <section className="card flex flex-col gap-3">
          <h2 className="font-display font-semibold">Word pack</h2>
          <div className="grid grid-cols-3 gap-1.5">
            {LOCAL_PACKS.map((p) => (
              <button
                key={p.id}
                onClick={() => setPackId(p.id)}
                className={`min-h-0 rounded-xl border-2 px-2 py-2 text-sm font-semibold transition ${
                  packId === p.id ? "border-brand bg-brand/20 text-white" : "border-line bg-panel2 text-muted"
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
          <h2 className="font-display font-semibold">Difficulty</h2>
          <div className="grid grid-cols-4 gap-1.5">
            {(["easy", "medium", "hard", "mixed"] as Difficulty[]).map((d) => (
              <button
                key={d}
                onClick={() => setDiff(d)}
                className={`min-h-0 rounded-xl border-2 px-2 py-2 text-sm font-semibold capitalize transition ${
                  diff === d ? "border-brand bg-brand/20 text-white" : "border-line bg-panel2 text-muted"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </section>

        <button className="btn-primary" disabled={!canStart} onClick={() => start([])}>
          {validNames.length < 3
            ? "Add at least 3 players"
            : !canStart
              ? "Names must be unique"
              : "Start game"}
        </button>
        <Link href="/" className="text-center text-sm text-brand hover:underline">
          ← Back to online
        </Link>
      </Shell>
    );
  }

  if (phase === "reveal") {
    const p = players[idx];
    const last = idx === players.length - 1;
    return (
      <Shell onEnd={endMatch}>
        <Stepper label="Secret reveal" now={idx + 1} total={players.length} />
        {gate ? (
          <Gate name={p.name} onOpen={() => setGate(false)} verb="see your secret" />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
            <p className="text-muted">{p.name}, hold to peek</p>
            <button
              className="card flex h-64 w-full select-none flex-col items-center justify-center gap-3"
              onPointerDown={() => setPeeking(true)}
              onPointerUp={() => setPeeking(false)}
              onPointerLeave={() => setPeeking(false)}
            >
              {peeking ? (
                p.role === "chameleon" ? (
                  <>
                    <span className="text-2xl font-black text-warn">You are the Chameleon</span>
                    <span className="text-sm text-muted">You have no word. Blend in.</span>
                  </>
                ) : (
                  <>
                    <span className="text-sm text-muted">Your word is</span>
                    <span className="font-display text-4xl font-bold text-brand">{p.word}</span>
                    {p.role === "doppelganger" && (
                      <span className="text-xs text-muted">(you may be the impostor - bluff it)</span>
                    )}
                  </>
                )
              ) : (
                <span className="text-lg font-semibold">Hold to peek</span>
              )}
            </button>
            <button
              className="btn-primary w-full"
              onClick={() => {
                setPeeking(false);
                if (last) beginClues(players);
                else {
                  setIdx((i) => i + 1);
                  setGate(true);
                }
              }}
            >
              {last ? "Everyone has seen their word" : "Got it - next player"}
            </button>
          </div>
        )}
      </Shell>
    );
  }

  if (phase === "clues") {
    return (
      <Shell onEnd={endMatch}>
        <Stepper label={`Round ${round}`} now={round} total={MAX_ROUNDS} />
        <h1 className="font-display text-2xl font-bold">Give your clues</h1>
        <p className="text-sm text-muted">
          In this order, each living player says <b>one word</b> about their secret word out loud -
          never the word itself. Pass the phone or just go around the circle.
        </p>
        <section className="card flex flex-col gap-2">
          {turnOrder.map((id, i) => (
            <div key={id} className="flex items-center gap-3">
              <span className="w-5 text-center font-bold text-muted">{i + 1}</span>
              <Avatar name={byId(id)!.name} seed={id} size={30} />
              <span className="font-medium">{byId(id)!.name}</span>
            </div>
          ))}
        </section>
        <button className="btn-primary" onClick={beginVote}>
          Everyone clued - start the vote
        </button>
      </Shell>
    );
  }

  if (phase === "vote") {
    const voter = voters[idx];
    const last = idx === voters.length - 1;
    return (
      <Shell onEnd={endMatch}>
        <Stepper label="Vote" now={idx + 1} total={voters.length} />
        {gate ? (
          <Gate name={voter.name} onOpen={() => setGate(false)} verb="cast your vote" />
        ) : (
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-2xl font-bold">{voter.name}, who is the impostor?</h1>
            <div className="grid grid-cols-2 gap-2">
              {alive
                .filter((p) => p.id !== voter.id)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setVpick(p.id)}
                    className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${
                      vpick === p.id ? "border-brand bg-brand/20" : "border-line bg-panel2"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              <button
                onClick={() => setVpick("skip")}
                className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${
                  vpick === "skip" ? "border-brand bg-brand/20" : "border-line bg-panel2"
                }`}
              >
                Skip
              </button>
            </div>
            <button
              className="btn-primary"
              disabled={!vpick}
              onClick={() => {
                const nv = { ...votes, [voter.id]: vpick };
                setVotes(nv);
                setVpick("");
                if (last) {
                  // resolveVote reads `votes`; pass the fresh tally explicitly.
                  const ejId = tally(nv);
                  setEjectedId(ejId);
                  if (!ejId) {
                    setResult("No one was voted out (a tie or Skip).");
                    setPhase("result");
                  } else {
                    const ps = players.map((p) => (p.id === ejId ? { ...p, alive: false } : p));
                    setPlayers(ps);
                    const ej = byId(ejId)!;
                    setResult(`${ej.name} was voted out - they were the ${roleLabel(ej.role)}.`);
                    setPhase("result");
                  }
                } else {
                  setIdx((i) => i + 1);
                  setGate(true);
                }
              }}
            >
              {last ? "Lock in final vote" : "Lock in - pass to next"}
            </button>
          </div>
        )}
      </Shell>
    );
  }

  if (phase === "result") {
    const ej = ejectedId ? byId(ejectedId) : null;
    const caughtImpostor = ej && isImpostor(ej.role);
    return (
      <Shell onEnd={endMatch}>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <h1 className="font-display text-3xl font-bold">{result}</h1>
          <button
            className="btn-primary w-full"
            onClick={() => {
              if (caughtImpostor && ej!.role !== "chameleon") {
                // A caught doppelganger gets one guess at the civilians' word.
                setGuess("");
                setPhase("lastguess");
              } else if (caughtImpostor) {
                // Chameleon has no word to guess; just resolve.
                afterEject(players, ejectedId, round);
              } else {
                afterEject(players, ejectedId, round);
              }
            }}
          >
            Continue
          </button>
        </div>
      </Shell>
    );
  }

  if (phase === "lastguess") {
    const ej = byId(ejectedId!)!;
    return (
      <Shell onEnd={endMatch}>
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-2xl font-bold">{ej.name}, one last guess</h1>
          <p className="text-sm text-muted">
            You were caught. Guess the Civilians&apos; secret word - get it right and the impostors steal
            the win.
          </p>
          <input
            className="input"
            autoFocus
            maxLength={40}
            placeholder="The civilians' word…"
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guess.trim() && submitGuess()}
          />
          <button className="btn-primary" disabled={!guess.trim()} onClick={submitGuess}>
            Lock in guess
          </button>
        </div>
      </Shell>
    );

    function submitGuess() {
      if (isCorrectGuess(guess, civilianWord, aliases)) {
        setWinner("impostors");
        setResult(`Correct - “${normalize(guess)}” was the word. Impostors win!`);
        setPhase("over");
      } else {
        afterEject(players, ejectedId, round);
      }
    }
  }

  // over
  return (
    <Shell>
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-3xl font-bold text-center">{result}</h1>
        <section className="card flex flex-col gap-2">
          <p className="text-sm text-muted">
            The word was <b className="text-brand">{civilianWord}</b>. The impostor&apos;s word was{" "}
            <b className="text-warn">{doppelWord}</b>.
          </p>
          {players.map((p) => (
            <div key={p.id} className="flex items-center gap-3">
              <Avatar name={p.name} seed={p.id} dim={!p.alive} />
              <span className="flex-1 font-medium">{p.name}</span>
              <span className={`text-sm ${isImpostor(p.role) ? "text-warn" : "text-good"}`}>
                {roleLabel(p.role)}
              </span>
            </div>
          ))}
        </section>
        <button className="btn-primary" onClick={() => start(used)}>
          Play again (new word)
        </button>
        <button className="btn-ghost" onClick={() => setPhase("setup")}>
          Change players
        </button>
        <Link href="/" className="text-center text-sm text-brand hover:underline">
          ← Back to online
        </Link>
      </div>
    </Shell>
  );
}

function roleLabel(r: Role): string {
  return r === "doppelganger" ? "Doppelganger" : r === "chameleon" ? "Chameleon" : "Civilian";
}

function Shell({ children, onEnd }: { children: React.ReactNode; onEnd?: () => void }) {
  return (
    <main className="flex flex-1 flex-col gap-5">
      {onEnd && (
        <div className="flex justify-end">
          <button onClick={onEnd} className="text-sm font-semibold text-bad hover:underline">
            End match
          </button>
        </div>
      )}
      {children}
    </main>
  );
}

function Stepper({ label, now, total }: { label: string; now: number; total: number }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-display font-semibold">{label}</span>
        <span className="text-muted">
          {now}/{total}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-panel2">
        <div className="h-full bg-brand transition-all" style={{ width: `${(now / total) * 100}%` }} />
      </div>
    </div>
  );
}

/** Cover screen so the previous player's secret is gone before the next looks. */
function Gate({ name, verb, onOpen }: { name: string; verb: string; onOpen: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
      <p className="text-muted">Pass the phone to</p>
      <h1 className="font-display text-4xl font-bold text-brand">{name}</h1>
      <p className="text-sm text-muted">Only {name} should look at the screen.</p>
      <button className="btn-primary w-full" onClick={onOpen}>
        I&apos;m {name} - {verb}
      </button>
    </div>
  );
}
