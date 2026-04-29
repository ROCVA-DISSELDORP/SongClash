"use client";

import Link from "next/link";
import { Room, Participant, Profile } from "@/types";

interface ScoreboardProps {
  room: Room;
  participants: (Participant & {
    profile: Pick<Profile, "username" | "avatar_url">;
  })[];
  currentUserId: string;
  isHost: boolean;
}

export default function Scoreboard({
  room,
  participants,
  currentUserId,
  isHost,
}: ScoreboardProps) {
  const sorted = [...participants].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  const isWinner = winner?.user_id === currentUserId;

  return (
    <main className="min-h-screen bg-surface text-white flex flex-col items-center justify-center p-6 max-w-lg mx-auto">
      <div className="w-full space-y-6 animate-slide-up">
        <div className="text-center space-y-2">
          <p className="text-5xl">{isWinner ? "🏆" : "🎵"}</p>
          <h2 className="text-3xl font-extrabold">
            {isWinner ? "Jij hebt gewonnen!" : `${winner?.profile.username} heeft gewonnen!`}
          </h2>
          <p className="text-white/50">Eindstand</p>
        </div>

        <div className="bg-surface-raised rounded-2xl p-4 space-y-2">
          {sorted.map((p, i) => {
            const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
            return (
              <div
                key={p.user_id}
                className={`flex items-center justify-between rounded-xl px-4 py-3 ${
                  p.user_id === currentUserId
                    ? "bg-brand/20 border border-brand/30"
                    : "bg-surface-overlay"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">{medal}</span>
                  <span className="font-semibold">{p.profile.username}</span>
                </div>
                <span className="text-xl font-extrabold text-brand-light">
                  {p.score}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex gap-3">
          <Link
            href="/dashboard"
            className="flex-1 text-center py-3 bg-surface-overlay hover:bg-surface-raised border border-white/10 rounded-xl font-semibold transition-colors"
          >
            Terug naar lobby
          </Link>
          {isHost && (
            <PlayAgainButton roomId={room.id} />
          )}
        </div>
      </div>
    </main>
  );
}

function PlayAgainButton({ roomId }: { roomId: string }) {
  const handlePlayAgain = async () => {
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    // Reset room to lobby state
    await supabase
      .from("rooms")
      .update({
        status: "lobby",
        round_number: 0,
        current_track_id: null,
        current_track_meta: null,
        start_timestamp: null,
      })
      .eq("id", roomId);
    // Reset all scores
    await supabase.from("participants").update({ score: 0, is_ready: false }).eq("room_id", roomId);
  };

  return (
    <button
      onClick={handlePlayAgain}
      className="flex-1 py-3 bg-brand hover:bg-brand-dark rounded-xl font-semibold transition-colors"
    >
      Nog een keer!
    </button>
  );
}
