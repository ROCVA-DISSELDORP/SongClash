"use client";

import { useEffect, useState } from "react";
import { Room } from "@/types";

export interface GameStateData {
  /** True while the client is waiting for the music to load */
  loadingTrack: boolean;
  /** Milliseconds elapsed since round start (for progress bars etc.) */
  elapsedMs: number;
}

/**
 * Derives client-side game state from the room object.
 */
export function useGameState(room: Room, _currentUserId: string): GameStateData {
  const [loadingTrack, setLoadingTrack] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);

  // When a new track arrives, show a brief loading state
  useEffect(() => {
    if (!room.current_track_id) return;
    setLoadingTrack(true);

    // Give the music player up to 3 s to start playback before showing input
    const timeout = setTimeout(() => setLoadingTrack(false), 3000);
    return () => clearTimeout(timeout);
  }, [room.current_track_id, room.round_number]);

  // Track elapsed time
  useEffect(() => {
    if (!room.start_timestamp || room.status !== "playing") return;

    const startTime = new Date(room.start_timestamp).getTime();

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      setElapsedMs(elapsed);
      if (elapsed >= room.round_duration_ms) clearInterval(interval);
    }, 200);

    return () => clearInterval(interval);
  }, [room.start_timestamp, room.round_duration_ms, room.round_number, room.status]);

  return { loadingTrack, elapsedMs };
}
