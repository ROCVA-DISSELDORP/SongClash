"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Room, Participant, Profile } from "@/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type ParticipantWithProfile = Participant & {
  profile: Pick<Profile, "username" | "avatar_url">;
};

/**
 * Subscribes to Supabase Realtime for a single room.
 * Returns the latest room state and participants list.
 */
export function useRoom(
  initialRoom: Room,
  initialParticipants: ParticipantWithProfile[],
  currentUserId: string
) {
  const [room, setRoom] = useState<Room>(initialRoom);
  const [participants, setParticipants] =
    useState<ParticipantWithProfile[]>(initialParticipants);

  const supabaseRef = useRef<SupabaseClient | null>(null);

  useEffect(() => {
    supabaseRef.current = createClient();
    const supabase = supabaseRef.current;
    if (!supabase) return;

    const roomChannel = supabase
      .channel(`room:${initialRoom.id}`)
      // Room row changes (status, round, track, timestamp)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${initialRoom.id}`,
        },
        (payload) => {
          setRoom((prev) => ({ ...prev, ...(payload.new as Partial<Room>) }));
        }
      )
      // Participant score / ready changes
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "participants",
          filter: `room_id=eq.${initialRoom.id}`,
        },
        (payload) => {
          const updated = payload.new as Participant;
          setParticipants((prev) =>
            prev.map((p) =>
              p.user_id === updated.user_id
                ? { ...p, score: updated.score, is_ready: updated.is_ready }
                : p
            )
          );
        }
      )
      // New participant joins
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "participants",
          filter: `room_id=eq.${initialRoom.id}`,
        },
        async (payload) => {
          const inserted = payload.new as Participant;
          // Fetch the matching profile
          const { data: profile } = await supabase
            .from("profiles")
            .select("username, avatar_url")
            .eq("id", inserted.user_id)
            .single();

          setParticipants((prev) => {
            if (prev.some((p) => p.user_id === inserted.user_id)) return prev;
            return [
              ...prev,
              {
                ...inserted,
                profile: profile ?? { username: "Onbekend", avatar_url: null },
              },
            ];
          });
        }
      )
      // Participant leaves
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "participants",
          filter: `room_id=eq.${initialRoom.id}`,
        },
        (payload) => {
          const deleted = payload.old as Partial<Participant>;
          setParticipants((prev) =>
            prev.filter((p) => p.user_id !== deleted.user_id)
          );
        }
      )
      .subscribe();

    // Cleanup on unmount – also remove the current user from participants
    return () => {
      supabase.removeChannel(roomChannel);
    };
  }, [initialRoom.id, supabase]);

  // Remove self from room on browser unload
  useEffect(() => {
    const handleUnload = () => {
      navigator.sendBeacon(
        `/api/leave-room`,
        JSON.stringify({ room_id: initialRoom.id, user_id: currentUserId })
      );
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, [initialRoom.id, currentUserId]);

  return { room, participants };
}
