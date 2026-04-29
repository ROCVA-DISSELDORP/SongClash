"use client";

import { useState, useEffect, useRef } from "react";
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
  const supabaseRef = useRef<SupabaseClient | null>(null);
  useEffect(() => { supabaseRef.current = createClient(); }, []);
  const [guess, setGuess] = useState("");
  const [result, setResult] = useState<GuessResult | null>(null);
  const [hasGuessed, setHasGuessed] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Countdown timer
  useEffect(() => {
    if (!room.start_timestamp) return;

    const interval = setInterval(() => {
      const elapsed = Date.now() - new Date(room.start_timestamp!).getTime();
      const remaining = Math.max(0, room.round_duration_ms - elapsed);
      setTimeLeft(Math.ceil(remaining / 1000));
      if (remaining <= 0) clearInterval(interval);
    }, 200);

    return () => clearInterval(interval);
  }, [room.start_timestamp, room.round_duration_ms, room.round_number]);

  // Reset guess state on new round
  useEffect(() => {
    setGuess("");
    setResult(null);
    setHasGuessed(false);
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

  const sortedParticipants = [...participants].sort(
    (a, b) => b.score - a.score
  );

  return (
    <main className="min-h-screen bg-surface text-white flex flex-col max-w-lg mx-auto">
      {/* Header */}
      <header className="flex items-center justify-between px-4 pt-6 pb-2">
        <div>
          <p className="text-xs text-white/40 uppercase tracking-widest">Ronde</p>
          <p className="text-2xl font-extrabold">
            {room.round_number}
            <span className="text-white/30 text-base font-normal">
              /{room.max_rounds}
            </span>
          </p>
        </div>
        {timeLeft !== null && (
          <div
            className={`text-3xl font-extrabold tabular-nums ${
              timeLeft <= 5 ? "text-red-400 animate-pulse" : "text-white"
            }`}
          >
            {timeLeft}
          </div>
        )}
      </header>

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

      {/* Loading state */}
      {gameState.loadingTrack && (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-white/50">
          <div className="w-10 h-10 border-2 border-brand border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Even wachten, we laden de muziek…</p>
        </div>
      )}

      {/* Guess input */}
      {!gameState.loadingTrack && (
        <div className="flex-1 flex flex-col justify-center px-4 gap-4">
          <div className="bg-surface-raised rounded-2xl p-5 space-y-4 animate-slide-up">
            <p className="text-white/60 text-sm text-center">
              Welk nummer is dit?
            </p>

            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={hasGuessed}
                placeholder="Artiest of nummer…"
                autoComplete="off"
                className="flex-1 px-4 py-3 bg-surface-overlay border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-brand transition-colors disabled:opacity-50"
              />
              <button
                onClick={submitGuess}
                disabled={hasGuessed || !guess.trim()}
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

          {/* Scoreboard sidebar */}
          <div className="bg-surface-raised rounded-2xl p-4 space-y-2">
            <p className="text-xs text-white/40 uppercase tracking-widest">
              Scoreboard
            </p>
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
                  <span className="text-sm font-medium">
                    {p.profile.username}
                  </span>
                </div>
                <span className="font-bold text-brand-light">{p.score}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
