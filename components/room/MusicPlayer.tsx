"use client";

import { useEffect, useRef, useState } from "react";
import { Room, MusicProvider } from "@/types";
import { SpotifyWebPlayer } from "@/lib/spotify/player";
import { TidalWebPlayer } from "@/lib/tidal/player";
import { createClient } from "@/lib/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";

interface MusicPlayerProps {
  room: Room;
  provider: MusicProvider;
  accessToken: string | null;
}

/**
 * Invisible component that handles server-forced synchronised playback.
 * It listens to room.start_timestamp and room.current_track_id and
 * calculates the correct seek position to keep all clients in sync.
 */
export default function MusicPlayer({
  room,
  provider,
  accessToken,
}: MusicPlayerProps) {
  const supabaseRef = useRef<SupabaseClient | null>(null);
  useEffect(() => { supabaseRef.current = createClient(); }, []);
  const playerRef = useRef<SpotifyWebPlayer | TidalWebPlayer | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [effectiveAccessToken, setEffectiveAccessToken] = useState<string | null>(accessToken);
  const [playerReady, setPlayerReady] = useState(false);
  const lastRoundRef = useRef<number>(-1);

  const handleTrackUnavailable = async (trackId: string) => {
    // Signal to server to skip this track
    await fetch("/api/skip-track", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ room_id: room.id, track_id: trackId }),
    });
  };

  useEffect(() => {
    let cancelled = false;

    const syncAccessToken = async () => {
      if (!supabaseRef.current) return;

      const { data } = await supabaseRef.current.auth.getSession();
      const sessionProviderToken = data.session?.provider_token ?? null;

      if (!cancelled) {
        setEffectiveAccessToken(sessionProviderToken ?? accessToken);
      }
    };

    syncAccessToken();

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  // Initialise player once
  useEffect(() => {
    if (!effectiveAccessToken || typeof window === "undefined") return;

    setPlayerError(null);
    setPlayerReady(false);

    const opts = {
      accessToken: effectiveAccessToken,
      onTrackUnavailable: handleTrackUnavailable,
      onError: (msg: string) => setPlayerError(msg),
      onReady: () => setPlayerReady(true),
    };

    if (provider === "spotify") {
      playerRef.current = new SpotifyWebPlayer(opts);
    } else {
      playerRef.current = new TidalWebPlayer(opts);
    }

    return () => {
      playerRef.current?.destroy();
      playerRef.current = null;
      setPlayerReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, effectiveAccessToken]);

  useEffect(() => {
    if (room.status !== "playing") return;
    if (effectiveAccessToken) return;

    if (provider === "spotify") {
      setPlayerError("Geen Spotify-koppeling gevonden. Log in via Spotify om muziek af te spelen.");
      return;
    }

    if (provider === "tidal") {
      setPlayerError("Geen Tidal-koppeling gevonden. Log in via Tidal om muziek af te spelen.");
    }
  }, [room.status, provider, effectiveAccessToken]);

  // Trigger playback when room state changes OR when the player becomes ready
  useEffect(() => {
    if (
      !room.current_track_id ||
      !room.start_timestamp ||
      room.status !== "playing" ||
      !playerReady ||
      !playerRef.current
    )
      return;

    // Avoid replaying the same round
    if (lastRoundRef.current === room.round_number) return;
    lastRoundRef.current = room.round_number;

    const startTime = new Date(room.start_timestamp).getTime();
    const now = Date.now();
    const seekMs = Math.max(0, now - startTime);

    playerRef.current.play(room.current_track_id, seekMs);
  }, [room.current_track_id, room.start_timestamp, room.round_number, room.status, playerReady]);

  // Pause when game ends or host pauses
  useEffect(() => {
    if (room.status !== "playing" || room.is_paused) {
      playerRef.current?.pause();
    }
  }, [room.status, room.is_paused]);

  // Resume when unpaused (re-trigger play from correct position)
  useEffect(() => {
    if (
      !room.is_paused &&
      room.status === "playing" &&
      room.current_track_id &&
      room.start_timestamp &&
      playerReady &&
      playerRef.current &&
      lastRoundRef.current === room.round_number
    ) {
      const startTime = new Date(room.start_timestamp).getTime();
      const seekMs = Math.max(0, Date.now() - startTime);
      playerRef.current.play(room.current_track_id, seekMs);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.is_paused]);

  if (playerError) {
    return (
      <div className="mx-4 mt-2 text-xs text-yellow-400 bg-yellow-400/10 border border-yellow-400/20 rounded-lg px-3 py-2">
        Muziekspeler: {playerError}
      </div>
    );
  }

  return null;
}
