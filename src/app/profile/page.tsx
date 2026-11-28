"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getName, getPlayerId } from "@/lib/socket";
import { supabaseEnabled } from "@/lib/supabase/client";
import {
  ensureSession,
  getUsername,
  getMyStats,
  getMyAchievements,
  isGuest,
  signInWithGoogle,
  getMyProfile,
  saveCosmetics,
  type Stats,
} from "@/lib/supabase/auth";
import { ACHIEVEMENTS, FRAMES, AVATAR_COLORS, levelFor } from "@/shared/types";
import { Avatar, PlayerStyles } from "@/components/ui";

export default function ProfilePage() {
  const [name, setName] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [badges, setBadges] = useState<string[]>([]);
  const [guest, setGuest] = useState(true);
  const [frame, setFrame] = useState<string>("none");
  const [color, setColor] = useState<string | null>(null);
  const [friendCode, setFriendCode] = useState<string | null>(null);
  const [myId, setMyId] = useState("me");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setName(getName());
    void (async () => {
      if (!supabaseEnabled) {
        setLoading(false);
        return;
      }
      await ensureSession();
      const uname = await getUsername();
      if (uname) setName(uname);
      setGuest(await isGuest());
      setStats(await getMyStats());
      setBadges(await getMyAchievements());
      const prof = await getMyProfile();
      if (prof) {
        setFrame(prof.frame ?? "none");
        setColor(prof.color);
        setFriendCode(prof.friend_code);
      }
      setMyId(getPlayerId());
      setLoading(false);
    })();
  }, []);

  return (
    <main className="flex flex-1 flex-col gap-5">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-bold">Your profile</h1>
        <Link href="/" className="text-sm text-brand hover:underline">
          ← Back
        </Link>
      </header>

      {!supabaseEnabled ? (
        <p className="text-sm text-muted">Profiles need an account backend, which isn&apos;t set up here.</p>
      ) : loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : (
        <div className="card flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold">{name || "You"}</h2>
            {guest && <span className="chip bg-warn/20 text-warn">guest</span>}
          </div>

          {stats && stats.games > 0 ? (
            <>
              <div className="flex items-center justify-between rounded-xl border border-line bg-panel2/50 px-4 py-2.5">
                <span className="font-display font-bold text-brand">Level {levelFor(stats.points)}</span>
                <span className="text-xs text-muted">{stats.points} XP</span>
              </div>
              {stats.streak_days > 0 && (
                <p className="text-center text-sm">
                  <b>{stats.streak_days}-day streak</b>
                  <span className="text-muted"> · best {stats.best_streak}</span>
                </p>
              )}
              <div className="grid grid-cols-3 gap-2 text-center">
                <Stat label="Games" value={stats.games} />
                <Stat label="Wins" value={stats.wins} />
                <Stat label="Win rate" value={`${Math.round((stats.wins / stats.games) * 100)}%`} />
                <Stat
                  label="Civilian W%"
                  value={stats.times_civilian ? `${Math.round((stats.civ_wins / stats.times_civilian) * 100)}%` : "-"}
                />
                <Stat
                  label="Impostor W%"
                  value={stats.times_impostor ? `${Math.round((stats.imp_wins / stats.times_impostor) * 100)}%` : "-"}
                />
                <Stat label="Guesses" value={stats.guesser_wins} />
              </div>
              {badges.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {ACHIEVEMENTS.filter((a) => badges.includes(a.id)).map((a) => (
                    <span key={a.id} title={a.desc} className="chip bg-panel2 text-ink">
                      {a.label}
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">Play a game to start tracking your stats.</p>
          )}

          {stats && (
            <div className="flex flex-col gap-2 rounded-xl border border-line bg-panel2/40 p-3">
              <div className="flex items-center gap-3">
                <PlayerStyles
                  players={[
                    { id: myId, name: name || "You", isHost: false, connected: true, alive: true, frame, color: color ?? undefined },
                  ]}
                >
                  <Avatar name={name || "You"} seed={myId} size={44} />
                </PlayerStyles>
                <p className="text-sm text-muted">Customise your avatar. Unlock more by levelling up.</p>
              </div>
              <p className="text-xs uppercase tracking-wide text-muted">Frame</p>
              <div className="flex flex-wrap gap-1.5">
                {FRAMES.map((f) => {
                  const locked = levelFor(stats.points) < f.minLevel;
                  return (
                    <button
                      key={f.id}
                      disabled={locked}
                      onClick={() => {
                        setFrame(f.id);
                        void saveCosmetics(f.id, color);
                      }}
                      className={`min-h-0 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        frame === f.id ? "border-brand bg-brand/20" : "border-line bg-panel2"
                      } ${locked ? "opacity-40" : ""}`}
                      title={locked ? `Unlocks at level ${f.minLevel}` : f.label}
                    >
                      {f.label}
                      {locked ? `${f.minLevel}` : ""}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs uppercase tracking-wide text-muted">Colour</p>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => {
                  const locked = levelFor(stats.points) < c.minLevel;
                  return (
                    <button
                      key={c.id}
                      disabled={locked}
                      onClick={() => {
                        setColor(c.id);
                        void saveCosmetics(frame, c.id);
                      }}
                      aria-label={`Colour ${c.id}${locked ? ` (unlocks at level ${c.minLevel})` : ""}`}
                      className={`h-7 w-7 rounded-full border-2 ${color === c.id ? "border-white" : "border-transparent"} ${locked ? "opacity-30" : ""}`}
                      style={{ background: c.id }}
                    />
                  );
                })}
              </div>
              <p className="text-xs text-muted">Cosmetics show to other players when you are signed in.</p>
            </div>
          )}

          {friendCode && (
            <p className="text-center text-sm text-muted">
              Friend code: <b className="tracking-widest text-ink">{friendCode}</b>
            </p>
          )}

          {guest && (
            <button className="btn-ghost" onClick={() => void signInWithGoogle()}>
              Sign in with Google to save progress
            </button>
          )}
        </div>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-line bg-panel2/50 px-2 py-2">
      <div className="font-display text-xl font-bold text-brand">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  );
}
