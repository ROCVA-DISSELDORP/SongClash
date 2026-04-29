"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Room, Participant, Profile, GuessResult } from "@/types";
import { GameStateData } from "@/hooks/useGameState";
import { createClient } from "@/lib/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import MusicPlayer from "./MusicPlayer";
import RoundTimer from "./RoundTimer";

interface GameBoardProps {
  room: Room;
  participants: (Participant & {
    profile: Pick<Profile, "username" | "avatar_url">;
  })[];
  currentUserId: string;
  currentUserProfile: Profile | null;
  gameState: GameStateData;
}

export default function GameBoard({
  room,
  participants,
  currentUserId,
  currentUserProfile,
  gameState,
}: GameBoardProps) {
  const router = useRouter();
  const supabaseRef = useRef<SupabaseClient | null>(null);
  useEffect(() => { supabaseRef.current = createClient(); }, []);
  const [guess, setGuess] = useState("");
  const [result, setResult] = useState<GuessResult | null>(null);
  const [hasGuessed, setHasGuessed] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [skipVoting, setSkipVoting] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [pauseLoading, setPauseLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isHost = room.host_id === currentUserId;

  // Countdown timer — stops when paused
  useEffect(() => {
    if (!room.start_timestamp || room.is_paused) return;

    const interval = setInterval(() => {
      const elapsed = Date.now() - new Date(room.start_timestamp!).getTime();
      const remaining = Math.max(0, room.round_duration_ms - elapsed);
      setTimeLeft(Math.ceil(remaining / 1000));
      if (remaining <= 0) clearInterval(interval);
    }, 200);

    return () => clearInterval(interval);
  }, [room.start_timestamp, room.round_duration_ms, room.round_number, room.is_paused]);

  // Reset guess state on new round
  useEffect(() => {
    setGuess("");
    setResult(null);
    setHasGuessed(false);
    setSkipVoting(false);
    inputRef.current?.focus();
  }, [room.round_number]);

  const submitGuess = async () => {
    if (!guess.trim() || hasGuessed) return;

    const track = room.current_track_meta;
    if (!track) return;

    // Client-side fuzzy match (case-insensitive, trim whitespace)
    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const guessNorm = normalize(guess);
    const titleNorm = normalize(track.title);
    const artistNorm = normalize(track.artist);
    const isCorrect =
      guessNorm.includes(titleNorm) ||
      titleNorm.includes(guessNorm) ||
      guessNorm.includes(artistNorm) ||
      artistNorm.includes(guessNorm);

    setHasGuessed(true);

    const { data, error } = await supabaseRef.current!.rpc("submit_guess", {
      p_room_id: room.id,
      p_round_number: room.round_number,
      p_is_correct: isCorrect,
    });

    if (error) {
      console.error("submit_guess error:", error);
      return;
    }

    setResult(data as GuessResult);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") submitGuess();
  };

  const voteSkip = async () => {
    setSkipVoting(true);
    await fetch("/api/vote-skip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: room.id }),
    });
    // Don't reset skipVoting — stay "voted" until round changes
  };

  const togglePause = async () => {
    setPauseLoading(true);
    await fetch("/api/toggle-pause", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: room.id }),
    });
    setPauseLoading(false);
  };

  const leaveRoom = async () => {
    await fetch("/api/leave-room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: room.id, user_id: currentUserId }),
    });
    router.push("/dashboard");
  };

  const sortedParticipants = [...participants].sort(
    (a, b) => b.score - a.score
  );

  const skipVotes: string[] = Array.isArray(room.skip_votes) ? room.skip_votes : [];
  const hasVotedSkip = skipVoting || skipVotes.includes(currentUserId);
  const totalPlayers = participants.length;
  const roundProgress = room.start_timestamp
    ? Math.min(
        100,
        ((Date.now() - new Date(room.start_timestamp).getTime()) / room.round_duration_ms) * 100
      )
    : 0;

  return (
    <main className="min-h-screen bg-surface text-white flex flex-col max-w-lg mx-auto">
      {/* Top bar */}
      <header className="flex items-center justify-between px-4 pt-5 pb-2 gap-3">
        {/* Exit button */}
        <button
          onClick={() => setShowExitConfirm(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-raised hover:bg-surface-overlay rounded-xl text-sm text-white/60 hover:text-white transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          Verlaten
        </button>

        {/* Round counter */}
        <div className="flex flex-col items-center">
          <p className="text-xs text-white/40 uppercase tracking-widest leading-none">Ronde</p>
          <p className="text-xl font-extrabold leading-tight">
            {room.round_number}
            <span className="text-white/30 text-sm font-normal">/{room.max_rounds}</span>
          </p>
        </div>

        {/* Timer + host pause */}
        <div className="flex items-center gap-2">
          {isHost && (
            <button
              onClick={togglePause}
              disabled={pauseLoading}
              title={room.is_paused ? "Hervatten" : "Pauzeren"}
              className="p-2 bg-surface-raised hover:bg-surface-overlay rounded-xl text-white/60 hover:text-white transition-colors disabled:opacity-40"
            >
              {room.is_paused ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
              )}
            </button>
          )}
          {timeLeft !== null && (
            <div
              className={`text-2xl font-extrabold tabular-nums min-w-[2.5rem] text-right ${
                room.is_paused
                  ? "text-yellow-400"
                  : timeLeft <= 5
                  ? "text-red-400 animate-pulse"
                  : "text-white"
              }`}
            >
              {room.is_paused ? "⏸" : timeLeft}
            </div>
          )}
        </div>
      </header>

      {/* Round progress bar */}
      <div className="h-1 mx-4 bg-surface-overlay rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            room.is_paused ? "bg-yellow-400/60" : timeLeft !== null && timeLeft <= 5 ? "bg-red-400" : "bg-brand"
          }`}
          style={{ width: room.is_paused ? `${roundProgress}%` : `${Math.max(0, 100 - roundProgress)}%` }}
        />
      </div>

      {/* Host-only round timer – advances to next track */}
      <RoundTimer
        room={room}
        currentUserId={currentUserId}
        currentUserProfile={currentUserProfile}
      />

      {/* Music player (hidden controls, handles sync playback) */}
      <MusicPlayer
        room={room}
        provider={currentUserProfile?.preferred_provider ?? "spotify"}
        accessToken={
          currentUserProfile?.preferred_provider === "tidal"
            ? currentUserProfile?.tidal_access_token ?? null
            : currentUserProfile?.spotify_access_token ?? null
        }
      />

      {/* Paused overlay */}
      {room.is_paused && (
        <div className="mx-4 mt-3 flex items-center gap-3 bg-yellow-400/10 border border-yellow-400/20 rounded-2xl px-4 py-3">
          <span className="text-yellow-400 text-xl">⏸</span>
          <div>
            <p className="text-sm font-semibold text-yellow-300">Spel gepauzeerd</p>
            <p className="text-xs text-yellow-400/70">
              {isHost ? "Klik op ▶ om door te gaan." : "De host heeft het spel gepauzeerd."}
            </p>
          </div>
        </div>
      )}

      {/* Loading state */}
      {gameState.loadingTrack && !room.is_paused && (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-white/50">
          <div className="w-10 h-10 border-2 border-brand border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Even wachten, we laden de muziek…</p>
        </div>
      )}

      {/* Game content */}
      {!gameState.loadingTrack && (
        <div className="flex-1 flex flex-col justify-center px-4 gap-4 pb-6 pt-3">
          {/* Track cover art (if available) */}
          {room.current_track_meta?.cover_url && (
            <div className="flex justify-center">
              <div className="w-28 h-28 rounded-2xl overflow-hidden shadow-xl ring-1 ring-white/10">
                <Image
                  src={room.current_track_meta.cover_url}
                  alt="Album cover"
                  width={112}
                  height={112}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}

          {/* Guess input */}
          <div className="bg-surface-raised rounded-2xl p-5 space-y-4">
            <p className="text-white/60 text-sm text-center">Welk nummer is dit?</p>

            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={hasGuessed || room.is_paused}
                placeholder="Artiest of nummer…"
                autoComplete="off"
                className="flex-1 px-4 py-3 bg-surface-overlay border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-brand transition-colors disabled:opacity-50"
              />
              <button
                onClick={submitGuess}
                disabled={hasGuessed || !guess.trim() || room.is_paused}
                className="px-5 py-3 bg-brand hover:bg-brand-dark rounded-xl font-semibold transition-colors disabled:opacity-40"
              >
                ✓
              </button>
            </div>

            {result && (
              <div
                className={`rounded-xl px-4 py-3 text-sm font-medium text-center ${
                  result.success
                    ? "bg-green-500/20 text-green-400"
                    : result.reason === "already_scored"
                    ? "bg-yellow-500/20 text-yellow-400"
                    : "bg-red-500/20 text-red-400"
                }`}
              >
                {result.success
                  ? `Correct! +1 punt (totaal: ${result.new_score})`
                  : result.reason === "already_scored"
                  ? "Te laat — iemand anders was sneller!"
                  : result.reason === "incorrect"
                  ? "Helaas, niet correct."
                  : "Probeer opnieuw."}
              </div>
            )}
          </div>

          {/* Scoreboard */}
          <div className="bg-surface-raised rounded-2xl p-4 space-y-2">
            <p className="text-xs text-white/40 uppercase tracking-widest">Scoreboard</p>
            {sortedParticipants.map((p, i) => (
              <div
                key={p.user_id}
                className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                  p.user_id === currentUserId
                    ? "bg-brand/20 border border-brand/30"
                    : "bg-surface-overlay"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-white/30 text-sm w-4">{i + 1}.</span>
                  <span className="text-sm font-medium">{p.profile.username}</span>
                </div>
                <span className="font-bold text-brand-light">{p.score}</span>
              </div>
            ))}
          </div>

          {/* Skip vote */}
          <div className="flex items-center gap-3">
            <button
              onClick={voteSkip}
              disabled={hasVotedSkip || room.is_paused}
              className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                hasVotedSkip
                  ? "bg-surface-overlay text-white/40 cursor-not-allowed"
                  : "bg-surface-overlay hover:bg-surface border border-white/10 text-white/70 hover:text-white"
              }`}
            >
              {hasVotedSkip ? "✓ Jij wil skippen" : "⏭ Nummer skippen"}
            </button>
            {skipVotes.length > 0 && (
              <span className="text-xs text-white/40 whitespace-nowrap">
                {skipVotes.length}/{totalPlayers}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Exit confirmation dialog */}
      {showExitConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-6">
          <div className="bg-surface-raised rounded-2xl p-6 w-full max-w-sm space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold">Kamer verlaten?</h3>
            <p className="text-sm text-white/60">
              Je verlaat de huidige game. Je score wordt niet opgeslagen.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-3 bg-surface-overlay hover:bg-surface border border-white/10 rounded-xl font-semibold transition-colors"
              >
                Annuleren
              </button>
              <button
                onClick={leaveRoom}
                className="flex-1 py-3 bg-red-500 hover:bg-red-600 rounded-xl font-semibold transition-colors"
              >
                Verlaten
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
