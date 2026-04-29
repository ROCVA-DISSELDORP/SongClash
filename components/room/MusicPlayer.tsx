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
  const lastRoundRef = useRef<number>(-1);

  const handleTrackUnavailable = async (trackId: string) => {
    // Signal to server to skip this track
    const session = await supabaseRef.current!.auth.getSession();
    await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/skip-track`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
        body: JSON.stringify({ room_id: room.id, track_id: trackId }),
      }
    );
  };

  // Initialise player once
  useEffect(() => {
    if (!accessToken || typeof window === "undefined") return;

    const opts = {
      accessToken,
      onTrackUnavailable: handleTrackUnavailable,
      onError: (msg: string) => setPlayerError(msg),
    };

    if (provider === "spotify") {
      playerRef.current = new SpotifyWebPlayer(opts);
    } else {
      playerRef.current = new TidalWebPlayer(opts);
    }

    return () => {
      playerRef.current?.destroy();
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, accessToken]);

  // Trigger playback when room state changes
  useEffect(() => {
    if (
      !room.current_track_id ||
      !room.start_timestamp ||
      room.status !== "playing" ||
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
  }, [room.current_track_id, room.start_timestamp, room.round_number, room.status]);

  // Pause when game ends
  useEffect(() => {
    if (room.status !== "playing") {
      playerRef.current?.pause();
    }
  }, [room.status]);

  if (playerError) {
    return (
      <div className="mx-4 mt-2 text-xs text-yellow-400 bg-yellow-400/10 border border-yellow-400/20 rounded-lg px-3 py-2">
        Muziekspeler: {playerError}
      </div>
    );
  }

  return null;
}
