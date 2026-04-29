"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import { Room, Participant, Profile } from "@/types";
import { createClient } from "@/lib/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";

const CURATED_PLAYLISTS = [
  { id: "37i9dQZF1DXcBWIGoYBM5M", name: "Today's Top Hits", label: "🔥 Top Hits" },
  { id: "37i9dQZEVXbMDoHDwVN2tF", name: "Top 50 - Global", label: "🌍 Top 50 Global" },
  { id: "37i9dQZF1DX5Ejj0EkURtP", name: "All Out 2010s", label: "📱 2010s" },
  { id: "37i9dQZF1DX4o1oenSJRJd", name: "All Out 2000s", label: "💿 2000s" },
  { id: "37i9dQZF1DXbTxeAdrVG2l", name: "All Out 90s", label: "📼 90s" },
  { id: "37i9dQZF1DX4UtSsGT1Sbe", name: "All Out 80s", label: "🕺 80s" },
  { id: "37i9dQZF1DXbFeCZpLqLdI", name: "Hot Hits NL", label: "🇳🇱 Hot Hits NL" },
  { id: "37i9dQZF1DWUa8ZRTfalHk", name: "Pop Rising", label: "🌟 Pop Rising" },
] as const;

/** Extract Spotify playlist ID from a URL, URI, or raw ID. */
function extractPlaylistId(input: string): string | null {
  const urlMatch = input.match(/playlist\/([A-Za-z0-9]+)/);
  if (urlMatch) return urlMatch[1];
  const uriMatch = input.match(/spotify:playlist:([A-Za-z0-9]+)/);
  if (uriMatch) return uriMatch[1];
  if (/^[A-Za-z0-9]{22}$/.test(input.trim())) return input.trim();
  return null;
}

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
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(CURATED_PLAYLISTS[0].id);
  const [customPlaylistInput, setCustomPlaylistInput] = useState("");
  const [customPlaylistError, setCustomPlaylistError] = useState<string | null>(null);
  const invitePath = `/room/${room.id}`;

  const copyInvite = async () => {
    const inviteUrl = `${window.location.origin}${invitePath}`;
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleReady = async () => {
    const me = participants.find((p) => p.user_id === currentUserId);
    if (!me || !supabaseRef.current) return;
    await supabaseRef.current
      .from("participants")
      .update({ is_ready: !me.is_ready })
      .eq("room_id", room.id)
      .eq("user_id", currentUserId);
  };

  const startGame = async () => {
    setStarting(true);
    setError(null);

    const res = await fetch("/api/start-game", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ room_id: room.id, playlist_id: selectedPlaylistId }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Kon het spel niet starten.");
      setStarting(false);
    }
    // On success the realtime update will trigger the room status change
  };

  const me = participants.find((p) => p.user_id === currentUserId);
  const guests = participants.filter((p) => p.user_id !== room.host_id);
  const allReady = guests.every((p) => p.is_ready);
  const canStart = isHost && participants.length >= 1 && allReady;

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
            {invitePath}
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

      {/* Playlist picker – host only */}
      {isHost && (
        <div className="bg-surface-raised rounded-2xl p-4 space-y-3">
          <p className="text-sm text-white/60 font-medium">Playlist kiezen</p>
          <div className="grid grid-cols-2 gap-2">
            {CURATED_PLAYLISTS.map((pl) => (
              <button
                key={pl.id}
                onClick={() => {
                  setSelectedPlaylistId(pl.id);
                  setCustomPlaylistInput("");
                  setCustomPlaylistError(null);
                }}
                className={`px-3 py-2 rounded-xl text-sm font-medium text-left transition-colors ${
                  selectedPlaylistId === pl.id && !customPlaylistInput
                    ? "bg-brand text-white"
                    : "bg-surface-overlay hover:bg-surface text-white/70"
                }`}
              >
                {pl.label}
              </button>
            ))}
          </div>
          <div className="space-y-1">
            <p className="text-xs text-white/40">Of plak een Spotify playlist-link:</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={customPlaylistInput}
                onChange={(e) => {
                  setCustomPlaylistInput(e.target.value);
                  setCustomPlaylistError(null);
                }}
                placeholder="https://open.spotify.com/playlist/..."
                className="flex-1 px-3 py-2 bg-surface-overlay border border-white/10 rounded-xl text-xs text-white placeholder-white/30 focus:outline-none focus:border-brand"
              />
              <button
                onClick={() => {
                  const id = extractPlaylistId(customPlaylistInput.trim());
                  if (id) {
                    setSelectedPlaylistId(id);
                    setCustomPlaylistError(null);
                  } else {
                    setCustomPlaylistError("Ongeldige playlist-link.");
                  }
                }}
                className="px-3 py-2 bg-surface-overlay hover:bg-surface border border-white/10 rounded-xl text-xs font-medium transition-colors"
              >
                Gebruik
              </button>
            </div>
            {customPlaylistError && (
              <p className="text-red-400 text-xs">{customPlaylistError}</p>
            )}
            {customPlaylistInput && extractPlaylistId(customPlaylistInput.trim()) === selectedPlaylistId && (
              <p className="text-green-400 text-xs">✓ Eigen playlist geselecteerd</p>
            )}
          </div>
        </div>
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
            {!allReady && participants.length >= 1 && (
              <p className="text-center text-sm text-white/40">
                Wacht tot alle spelers klaar zijn…
              </p>
            )}
            {participants.length < 1 && (
              <p className="text-center text-sm text-white/40">
                Minimaal 1 speler nodig om te starten.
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
