"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";

interface CreateRoomButtonProps {
  userId: string;
}

export default function CreateRoomButton({ userId }: CreateRoomButtonProps) {
  const supabaseRef = useRef<SupabaseClient | null>(null);
  useEffect(() => { supabaseRef.current = createClient(); }, []);
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createRoom = async () => {
    setLoading(true);
    setError(null);

    const { data, error } = await supabaseRef.current!
      .from("rooms")
      .insert({ host_id: userId })
      .select("id")
      .single();

    if (error || !data) {
      setError(error?.message ?? "Kon geen room aanmaken. Probeer het opnieuw.");
      setLoading(false);
      return;
    }

    // Auto-join as participant
    const { error: participantError } = await supabaseRef.current!
      .from("participants")
      .insert({ room_id: data.id, user_id: userId });

    if (participantError) {
      setError(participantError.message);
      setLoading(false);
      return;
    }

    router.push(`/room/${data.id}`);
  };

  return (
    <div className="bg-surface-raised rounded-2xl p-6 space-y-3">
      <h3 className="font-semibold text-white/80">Nieuwe room aanmaken</h3>
      <p className="text-sm text-white/50">
        Jij wordt de host. Deel de link met je vrienden.
      </p>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      <button
        onClick={createRoom}
        disabled={loading}
        className="w-full py-3 bg-brand hover:bg-brand-dark font-semibold rounded-xl transition-colors disabled:opacity-60"
      >
        {loading ? "Aanmaken…" : "Room aanmaken"}
      </button>
    </div>
  );
}
