"use client";

import { useEffect, useRef } from "react";
import { Room, Profile } from "@/types";

interface RoundTimerProps {
  room: Room;
  currentUserId: string;
  currentUserProfile: Profile | null;
}

/**
 * Invisible component that the HOST uses to advance rounds after time is up.
 * Only renders logic for the host player. Respects is_paused.
 */
export default function RoundTimer({
  room,
  currentUserId,
  currentUserProfile: _profile,
}: RoundTimerProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roundRef = useRef<number>(-1);

  useEffect(() => {
    if (room.host_id !== currentUserId) return;
    if (room.status !== "playing") return;
    if (!room.start_timestamp) return;
    if (room.is_paused) {
      // Clear any pending timer while paused
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    // (Re-)schedule the timer whenever the round or pause state changes
    if (timerRef.current) clearTimeout(timerRef.current);

    roundRef.current = room.round_number;

    const startTime = new Date(room.start_timestamp).getTime();
    const endsAt = startTime + room.round_duration_ms;
    const delay = Math.max(0, endsAt - Date.now()) + 1000; // +1s grace

    timerRef.current = setTimeout(async () => {
      await fetch("/api/next-track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: room.id }),
      });
    }, delay);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [
    room.host_id,
    room.id,
    room.round_number,
    room.start_timestamp,
    room.round_duration_ms,
    room.status,
    room.is_paused,
    currentUserId,
  ]);

  return null;
}

