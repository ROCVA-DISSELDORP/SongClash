"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import { Room, Participant, Profile } from "@/types";
import { createClient } from "@/lib/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";

interface LobbyProps {
  room: Room;
  participants: (Participant & {
    profile: Pick<Profile, "username" | "avatar_url">;
  })[];
  currentUserId: string;
  isHost: boolean;
}

export default function Lobby({
  room,
  participants,
  currentUserId,
  isHost,
}: LobbyProps) {
  const supabaseRef = useRef<SupabaseClient | null>(null);
  useEffect(() => { supabaseRef.current = createClient(); }, []);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/room/${room.id}`
      : `/room/${room.id}`;

  const copyInvite = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleReady = async () => {
    const me = participants.find((p) => p.user_id === currentUserId);
    if (!me) return;
    await supabase
      .from("participants")
      .update({ is_ready: !me.is_ready })
      .eq("room_id", room.id)
      .eq("user_id", currentUserId);
  };

  const startGame = async () => {
    setStarting(true);
    setError(null);

    const res = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/start-game`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${(await supabaseRef.current!.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ room_id: room.id }),
      }
    );

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Kon het spel niet starten.");
      setStarting(false);
    }
    // On success the realtime update will trigger the room status change
  };

  const me = participants.find((p) => p.user_id === currentUserId);
  const allReady = participants.every((p) => p.is_ready);
  const canStart = isHost && participants.length >= 2 && allReady;

  return (
    <main className="min-h-screen bg-surface text-white p-4 max-w-lg mx-auto space-y-6">
      <header className="text-center pt-8">
        <h1 className="text-3xl font-extrabold">
          <span className="text-white">Song</span>
          <span className="text-brand">Clash</span>
        </h1>
        <p className="text-white/50 text-sm mt-1">Lobby</p>
      </header>

      {/* Invite */}
      <div className="bg-surface-raised rounded-2xl p-4 space-y-2">
        <p className="text-sm text-white/60 font-medium">Uitnodigingslink</p>
        <div className="flex gap-2">
          <code className="flex-1 bg-surface-overlay rounded-lg px-3 py-2 text-xs text-white/70 truncate">
            {inviteUrl}
          </code>
          <button
            onClick={copyInvite}
            className="px-3 py-2 bg-brand hover:bg-brand-dark rounded-lg text-xs font-semibold transition-colors"
          >
            {copied ? "Gekopieerd!" : "Kopieer"}
          </button>
        </div>
      </div>

      {/* Participants */}
      <div className="bg-surface-raised rounded-2xl p-4 space-y-3">
        <p className="text-sm text-white/60 font-medium">
          Spelers ({participants.length}/4)
        </p>
        <ul className="space-y-2">
          {participants.map((p) => (
            <li
              key={p.user_id}
              className="flex items-center justify-between bg-surface-overlay rounded-xl px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <PlayerAvatar
                  username={p.profile.username}
                  avatarUrl={p.profile.avatar_url}
                />
                <span className="font-medium">{p.profile.username}</span>
                {p.user_id === room.host_id && (
                  <span className="text-xs bg-brand/20 text-brand-light px-2 py-0.5 rounded-full">
                    Host
                  </span>
                )}
              </div>
              <ReadyBadge isReady={p.is_ready} />
            </li>
          ))}
        </ul>
      </div>

      {error && (
        <p className="text-red-400 text-sm bg-red-400/10 border border-red-400/20 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      {/* Actions */}
      <div className="space-y-3 pb-8">
        {!isHost && (
          <button
            onClick={toggleReady}
            className={`w-full py-3 rounded-xl font-semibold transition-colors ${
              me?.is_ready
                ? "bg-green-600 hover:bg-green-700"
                : "bg-surface-overlay hover:bg-surface-raised border border-white/10"
            }`}
          >
            {me?.is_ready ? "Klaar! (klik om te annuleren)" : "Ik ben klaar"}
          </button>
        )}

        {isHost && (
          <>
            {!allReady && participants.length >= 2 && (
              <p className="text-center text-sm text-white/40">
                Wacht tot alle spelers klaar zijn…
              </p>
            )}
            {participants.length < 2 && (
              <p className="text-center text-sm text-white/40">
                Minimaal 2 spelers nodig om te starten.
              </p>
            )}
            <button
              onClick={startGame}
              disabled={!canStart || starting}
              className="w-full py-3 bg-brand hover:bg-brand-dark font-semibold rounded-xl transition-colors disabled:opacity-40"
            >
              {starting ? "Spel starten…" : "Spel starten"}
            </button>
          </>
        )}
      </div>
    </main>
  );
}

function PlayerAvatar({
  username,
  avatarUrl,
}: {
  username: string;
  avatarUrl: string | null;
}) {
  if (avatarUrl) {
    return (
      <Image
        src={avatarUrl}
        alt={username}
        width={32}
        height={32}
        className="rounded-full"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-full bg-brand/40 flex items-center justify-center text-sm font-bold">
      {username[0]?.toUpperCase()}
    </div>
  );
}

function ReadyBadge({ isReady }: { isReady: boolean }) {
  return (
    <span
      className={`text-xs px-2 py-1 rounded-full font-medium ${
        isReady
          ? "bg-green-500/20 text-green-400"
          : "bg-white/5 text-white/30"
      }`}
    >
      {isReady ? "Klaar" : "Wacht"}
    </span>
  );
}
