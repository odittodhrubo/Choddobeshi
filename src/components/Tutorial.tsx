"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui";

// A scripted, offline walkthrough of one game. No socket: every "player" and
// move here is canned, so a newcomer can learn the flow and, crucially, what to
// type, before joining a real room. The player's own typed clue/answer is fed
// back into later steps (via {clue}/{answer} tokens), with light feedback.

type Mode = "classic" | "questions" | "chameleon";
type Row = { name: string; value?: string; flag?: boolean; you?: boolean };
type Panel = { title: string; rows: Row[] };

type Step =
  | { kind: "info"; text: string; panel?: Panel }
  | { kind: "type"; text: string; hint: string; placeholder: string; store: "clue" | "answer"; panel?: Panel }
  | { kind: "pick"; text: string; target: string; options: string[]; wrongText?: string; panel?: Panel };

type Vars = { clue?: string; answer?: string; feedback?: string };

/** Feedback on the player's own move. Cheap checks, so it feels responsive. */
function feedbackFor(mode: Mode, store: "clue" | "answer", raw: string): string {
  const v = raw.trim();
  const multi = v.split(/\s+/).length > 1;
  if (store === "answer") {
    return multi
      ? `“${v}” works - in a real game a word or two is fine, just don't stand out like the imposter.`
      : `“${v}” is a solid answer - blend in with the crowd and you're safe.`;
  }
  if (multi) return `“${v}” is more than one word - in a real game a clue must be ONE word.`;
  if (v.toLowerCase() === "coffee") return `Careful! “${v}” is the secret word itself - never say your own word, it reveals you.`;
  if (mode === "chameleon")
    return `“${v}” - if that fits the theme you'll blend in. Too random and the Civilians catch you.`;
  return `Nice - “${v}” points at Coffee without giving it away. Stay close, but never too obvious.`;
}

const CLASSIC: Step[] = [
  {
    kind: "info",
    text:
      "You're a Civilian. Your secret word is Coffee. Most players share it; one impostor got a similar word (and may not even know it). Keep your word secret.",
    panel: { title: "Your role", rows: [{ name: "You", value: "Civilian · word: Coffee", you: true }] },
  },
  {
    kind: "type",
    store: "clue",
    text:
      "Clue round: everyone says ONE word hinting at their word - never the word itself, no repeats. Give a clue for Coffee.",
    hint: "Try typing: morning",
    placeholder: "one word…",
    panel: { title: "Your word: Coffee", rows: [{ name: "You", value: "type your clue", you: true }] },
  },
  {
    kind: "info",
    text: "{feedback}",
    panel: { title: "Your clue", rows: [{ name: "You", value: "{clue}", you: true }] },
  },
  {
    kind: "info",
    text: "Clues are in. Rafi said “leaves” - that fits Tea far better than Coffee. That's a red flag.",
    panel: {
      title: "Round 1 clues",
      rows: [
        { name: "You", value: "{clue}", you: true },
        { name: "Mina", value: "beans" },
        { name: "Rafi", value: "leaves", flag: true },
        { name: "Deshi", value: "cup" },
      ],
    },
  },
  {
    kind: "pick",
    text: "Discuss, then vote out your suspect. Who felt off? Tap them.",
    target: "Rafi",
    options: ["Mina", "Rafi", "Deshi", "Skip"],
    panel: {
      title: "Vote",
      rows: [
        { name: "Mina", value: "beans" },
        { name: "Rafi", value: "leaves", flag: true },
        { name: "Deshi", value: "cup" },
      ],
    },
  },
  {
    kind: "info",
    text:
      "Caught! Rafi was the Doppelganger with the word Tea. A caught impostor gets ONE guess at the Civilians' word.",
    panel: { title: "Ejected", rows: [{ name: "Rafi", value: "Doppelganger · Tea", flag: true }] },
  },
  {
    kind: "info",
    text: "Rafi guessed “Tea” - wrong. The Civilians win. That's a full round!",
    panel: { title: "Result", rows: [{ name: "Civilians", value: "win" }] },
  },
];

const QUESTIONS: Step[] = [
  {
    kind: "info",
    text:
      "Questions mode: no roles are shown. Everyone answers prompts out loud. One player - the imposter - secretly got a DIFFERENT prompt. Spot them by odd answers.",
    panel: { title: "Your prompt", rows: [{ name: "You", value: "“Name a breakfast food”", you: true }] },
  },
  {
    kind: "type",
    store: "answer",
    text: "Answer your prompt in a word or two. Make it blend in with everyone else.",
    hint: "e.g. eggs",
    placeholder: "your answer…",
    panel: { title: "“Name a breakfast food”", rows: [{ name: "You", value: "type your answer", you: true }] },
  },
  {
    kind: "info",
    text: "{feedback}",
    panel: { title: "Your answer", rows: [{ name: "You", value: "{answer}", you: true }] },
  },
  {
    kind: "info",
    text: "Answers are in. Rafi said “steak” - a dinner food. Their secret prompt was different. Suspicious.",
    panel: {
      title: "Answers",
      rows: [
        { name: "You", value: "{answer}", you: true },
        { name: "Mina", value: "cereal" },
        { name: "Rafi", value: "steak", flag: true },
        { name: "Deshi", value: "toast" },
      ],
    },
  },
  {
    kind: "pick",
    text: "One vote decides it. Tap the odd one out.",
    target: "Rafi",
    options: ["Mina", "Rafi", "Deshi", "Skip"],
    panel: {
      title: "Vote",
      rows: [
        { name: "Mina", value: "cereal" },
        { name: "Rafi", value: "steak", flag: true },
        { name: "Deshi", value: "toast" },
      ],
    },
  },
  {
    kind: "info",
    text: "Correct! Rafi's prompt was “Name a dinner food”. Catch the imposter and the Civilians win.",
    panel: { title: "Result", rows: [{ name: "Civilians", value: "win" }] },
  },
];

const CHAMELEON: Step[] = [
  {
    kind: "info",
    text:
      "This time YOU are the Chameleon. You get NO word. Everyone else shares a secret word - you must guess the vibe from their clues and blend in. Don't get voted out.",
    panel: { title: "Your role", rows: [{ name: "You", value: "Chameleon · no word", you: true }] },
  },
  {
    kind: "info",
    text: "Others clue first. “beans”, “mug”, “morning” - the secret word is almost certainly Coffee. Use that.",
    panel: {
      title: "Clues so far",
      rows: [
        { name: "Mina", value: "beans" },
        { name: "Rafi", value: "mug" },
        { name: "Deshi", value: "morning" },
      ],
    },
  },
  {
    kind: "type",
    store: "clue",
    text: "Your turn. Give ONE word that fits Coffee so you blend in - but not so obvious you look like you're copying.",
    hint: "e.g. hot",
    placeholder: "one word…",
    panel: { title: "You have no word - bluff it", rows: [{ name: "You", value: "type your clue", you: true }] },
  },
  {
    kind: "info",
    text: "{feedback}",
    panel: {
      title: "Round 1 clues",
      rows: [
        { name: "Mina", value: "beans" },
        { name: "Rafi", value: "mug" },
        { name: "Deshi", value: "morning" },
        { name: "You", value: "{clue}", you: true },
      ],
    },
  },
  {
    kind: "pick",
    text:
      "Now everyone votes. You don't know who's who, but casting your vote on a confident Civilian throws off suspicion. Tap Mina.",
    target: "Mina",
    options: ["Mina", "Rafi", "Deshi", "Skip"],
    wrongText: "Any Civilian works to deflect - try Mina.",
    panel: {
      title: "Vote",
      rows: [
        { name: "Mina", value: "beans" },
        { name: "Rafi", value: "mug" },
        { name: "Deshi", value: "morning" },
      ],
    },
  },
  {
    kind: "info",
    text:
      "Your clue fit in - no one caught you this round. Chameleons win by surviving until impostors equal the Civilians. Blend in, deflect, outlast.",
    panel: { title: "Result", rows: [{ name: "You", value: "survived", you: true }] },
  },
];

const SCRIPTS: Record<Mode, Step[]> = { classic: CLASSIC, questions: QUESTIONS, chameleon: CHAMELEON };
const TITLES: Record<Mode, string> = { classic: "Classic", questions: "Questions", chameleon: "Chameleon" };

export default function Tutorial({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const steps = SCRIPTS[mode];
  const [i, setI] = useState(0);
  const [draft, setDraft] = useState("");
  const [wrong, setWrong] = useState(false);
  const [vars, setVars] = useState<Vars>({});
  const step = steps[i];
  const last = i === steps.length - 1;

  const subst = (s: string) =>
    s
      .replace(/\{clue\}/g, vars.clue ?? "-")
      .replace(/\{answer\}/g, vars.answer ?? "-")
      .replace(/\{feedback\}/g, vars.feedback ?? "");

  function advance() {
    setDraft("");
    setWrong(false);
    if (last) onClose();
    else setI((n) => n + 1);
  }

  function submitType(s: Extract<Step, { kind: "type" }>) {
    const value = draft.trim();
    if (!value) return;
    setVars((v) => ({ ...v, [s.store]: value, feedback: feedbackFor(mode, s.store, value) }));
    advance();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${mode} tutorial`}
      onClick={onClose}
    >
      <div
        className="card flex max-h-[90vh] w-full max-w-md flex-col gap-4 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display font-semibold">
            {TITLES[mode]} demo
            <span className="ml-2 text-xs text-muted">
              Step {i + 1}/{steps.length}
            </span>
          </h2>
          <button onClick={onClose} aria-label="Close tutorial" className="text-muted hover:text-ink">
            ✕
          </button>
        </div>

        <div className="h-1 overflow-hidden rounded-full bg-panel2">
          <div className="h-full bg-brand transition-all" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
        </div>

        {step.panel && (
          <div className="rounded-xl border border-line bg-panel2/50 p-3">
            <p className="mb-2 text-xs uppercase tracking-wide text-muted">{subst(step.panel.title)}</p>
            <div className="flex flex-col gap-1.5">
              {step.panel.rows.map((r) => (
                <div
                  key={r.name}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${
                    r.flag ? "bg-bad/10" : r.you ? "bg-brand/10" : ""
                  }`}
                >
                  <Avatar name={r.name} seed={r.name} size={28} />
                  <span className="font-medium">{r.name}</span>
                  {r.value && <span className="ml-auto text-sm text-muted">{subst(r.value)}</span>}
                  {r.flag && <span title="Looks off"></span>}
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-sm">{subst(step.text)}</p>

        {step.kind === "type" && (
          <>
            <p className="text-xs text-brand">{step.hint}</p>
            <div className="flex gap-2">
              <input
                className="input"
                autoFocus
                value={draft}
                placeholder={step.placeholder}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitType(step)}
              />
              <button className="btn-primary shrink-0" disabled={!draft.trim()} onClick={() => submitType(step)}>
                Send
              </button>
            </div>
          </>
        )}

        {step.kind === "pick" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {step.options.map((o) => (
                <button
                  key={o}
                  onClick={() => (o === step.target ? advance() : setWrong(true))}
                  className="rounded-xl border-2 border-line bg-panel2 px-3 py-2 text-sm font-semibold transition hover:border-brand/60"
                >
                  {o}
                </button>
              ))}
            </div>
            {wrong && (
              <p className="text-xs text-bad">
                {step.wrongText ?? `Look again - ${step.target}'s move was the odd one out.`}
              </p>
            )}
          </>
        )}

        {step.kind === "info" && (
          <button className="btn-primary" onClick={advance}>
            {last ? "Finish" : "Next"}
          </button>
        )}
      </div>
    </div>
  );
}
