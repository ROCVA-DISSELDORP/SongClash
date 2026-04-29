"use client";

import { useEffect, useRef } from "react";
import { Room, Profile } from "@/types";
import { createClient } from "@/lib/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";

interface RoundTimerProps {
  room: Room;
  currentUserId: string;
  currentUserProfile: Profile | null;
}

/**
 * Invisible component that the HOST uses to advance rounds after time is up.
 * Only renders logic for the host player.
 */
export default function RoundTimer({
  room,
  currentUserId,
  currentUserProfile: _profile,
}: RoundTimerProps) {
  const supabaseRef = useRef<SupabaseClient | null>(null);
  useEffect(() => { supabaseRef.current = createClient(); }, []);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roundRef = useRef<number>(-1);

  useEffect(() => {
    if (room.host_id !== currentUserId) return;
    if (room.status !== "playing") return;
    if (!room.start_timestamp) return;
    if (roundRef.current === room.round_number) return;

    roundRef.current = room.round_number;

    const startTime = new Date(room.start_timestamp).getTime();
    const endsAt = startTime + room.round_duration_ms;
    const delay = Math.max(0, endsAt - Date.now()) + 1000; // +1s grace

    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(async () => {
      const session = await supabaseRef.current!.auth.getSession();
      await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/next-track`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
          body: JSON.stringify({ room_id: room.id }),
        }
      );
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
    currentUserId,
    supabase,
  ]);

  return null;
}
