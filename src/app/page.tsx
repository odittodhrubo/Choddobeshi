"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { socket, getName, setName, getPlayerId, setSocketToken } from "@/lib/socket";
import { supabaseEnabled } from "@/lib/supabase/client";
import {
  ensureSession,
  accessToken,
  getUsername,
  saveUsername,
} from "@/lib/supabase/auth";
import { featuredPack, WORD_PACKS } from "@/shared/types";
import Tutorial from "@/components/Tutorial";

export default function Home() {
  const router = useRouter();
  const [name, setNameState] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState<"classic" | "questions" | "chameleon" | null>(null);

  useEffect(() => {
    setNameState(getName());
    const params = new URLSearchParams(location.search);
    if (params.get("kicked") === "1") {
      setError("You were removed from the room.");
      history.replaceState(null, "", "/");
    }
    // Arrived from a shared link or QR scan: prefill the room code. If a name is
    // already saved, go straight in; otherwise they enter a name and tap Join.
    const join = params.get("join");
    if (join) {
      const c = join.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
      setCode(c);
      history.replaceState(null, "", "/");
      if (c.length === 4 && getName()) router.replace(`/room/${c}`);
    }
    // Guest session + token, then load profile/stats (all optional).
    void (async () => {
      if (!supabaseEnabled) return;
      await ensureSession();
      setSocketToken(await accessToken());
      const uname = await getUsername();
      if (uname && !getName()) {
        setName(uname);
        setNameState(uname);
      }
    })();
  }, []);

  function saveName(): boolean {
    const n = name.trim();
    if (n.length < 1) {
      setError("Enter a name first");
      return false;
    }
    setName(n);
    setError("");
    if (supabaseEnabled) void saveUsername(n);
    return true;
  }

  function createRoom() {
    if (!saveName() || busy) return;
    setBusy(true);
    const onCreated = ({ code }: { code: string }) => {
      socket.off("room:created", onCreated);
      socket.off("error", onErr);
      router.push(`/room/${code}`);
    };
    const onErr = (e: { message: string }) => {
      socket.off("room:created", onCreated);
      socket.off("error", onErr);
      setBusy(false);
      setError(e.message);
    };
    socket.on("room:created", onCreated);
    socket.on("error", onErr);
    if (!socket.connected) socket.connect();
    socket.emit("room:create", { name: name.trim(), playerId: getPlayerId() });
  }

  function joinRoom() {
    if (!saveName()) return;
    const c = code.trim().toUpperCase();
    if (c.length !== 4) {
      setError("Room codes are 4 letters");
      return;
    }
    router.push(`/room/${c}`);
  }

  return (
    <main className="flex flex-1 flex-col justify-center gap-6">
      <header className="flex flex-col items-center text-center">
        <h1 className="sr-only">Choddobeshi</h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="Choddobeshi" width={208} height={208} className="h-52 w-52" />
        <p className="mt-1 text-muted">
          Spot the <span className="text-brand">Doppelganger</span> and the{" "}
          <span className="text-warn">Chameleon</span>.
        </p>
      </header>

      <nav className="flex flex-wrap justify-center gap-2">
        <NavPill href="/how-to-play" label="How to play" />
        {supabaseEnabled && <NavPill href="/profile" label="Profile" />}
        {supabaseEnabled && <NavPill href="/leaderboard" label="Leaderboard" />}
        {supabaseEnabled && <NavPill href="/friends" label="Friends" />}
        {supabaseEnabled && <NavPill href="/contribute" label="Suggest" />}
      </nav>

      <p className="text-center text-sm text-muted">
        Today&apos;s daily pack:{" "}
        <b className="text-warn">{WORD_PACKS.find((w) => w.id === featuredPack())?.name}</b>
        <span> - winners earn +1 point</span>
      </p>

      <div className="card flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">Your name</span>
          <input
            className="input"
            value={name}
            maxLength={16}
            placeholder="e.g. Rafi"
            onChange={(e) => setNameState(e.target.value)}
          />
        </label>

        <button className="btn-primary" onClick={createRoom} disabled={busy}>
          {busy ? "Creating…" : "Create a room"}
        </button>

        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          OR JOIN
          <span className="h-px flex-1 bg-line" />
        </div>

        <div className="flex gap-2">
          <input
            className="input uppercase tracking-widest"
            value={code}
            maxLength={4}
            placeholder="CODE"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && joinRoom()}
          />
          <button className="btn-ghost shrink-0" onClick={joinRoom}>
            Join
          </button>
        </div>

        {error && <p className="text-sm text-bad">{error}</p>}

        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          OR
          <span className="h-px flex-1 bg-line" />
        </div>

        <Link href="/local" className="btn-ghost text-center">
          Play offline (pass &amp; play)
        </Link>
      </div>

      <div className="card flex flex-col gap-3">
        <div>
          <h2 className="font-display font-semibold">New here? Try a demo</h2>
          <p className="text-xs text-muted">A quick scripted game that shows you exactly what to do.</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => setDemo("classic")}
            className="flex flex-col items-start gap-0.5 rounded-xl border-2 border-line bg-panel2 px-3 py-2.5 text-left transition hover:border-brand/60"
          >
            <span className="font-semibold">Classic</span>
            <span className="text-[11px] text-muted">Catch the impostor</span>
          </button>
          <button
            onClick={() => setDemo("questions")}
            className="flex flex-col items-start gap-0.5 rounded-xl border-2 border-line bg-panel2 px-3 py-2.5 text-left transition hover:border-brand/60"
          >
            <span className="font-semibold">Questions</span>
            <span className="text-[11px] text-muted">Odd prompt out</span>
          </button>
          <button
            onClick={() => setDemo("chameleon")}
            className="flex flex-col items-start gap-0.5 rounded-xl border-2 border-line bg-panel2 px-3 py-2.5 text-left transition hover:border-brand/60"
          >
            <span className="font-semibold">Chameleon</span>
            <span className="text-[11px] text-muted">Bluff with no word</span>
          </button>
        </div>
      </div>


      {demo && <Tutorial mode={demo} onClose={() => setDemo(null)} />}
    </main>
  );
}

function NavPill({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="rounded-full border border-line bg-panel2/60 px-4 py-1.5 text-sm font-medium transition hover:border-brand/60 hover:text-brand"
    >
      {label}
    </Link>
  );
}
