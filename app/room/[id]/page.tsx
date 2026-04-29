import { createClient } from "@/lib/supabase/server";
import { ensureProfile } from "../../../lib/supabase/ensureProfile";
import { redirect, notFound } from "next/navigation";
import RoomClient from "@/components/room/RoomClient";

interface RoomPageProps {
  params: Promise<{ id: string }>;
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { id } = await params;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/auth/login?redirect=/room/${id}`);
  }

  const profile = await ensureProfile(supabase, user);

  // Fetch room
  const { data: room } = await supabase
    .from("rooms")
    .select("*")
    .eq("id", id)
    .single();

  if (!room) notFound();

  // Auto-join if not already a participant
  await supabase
    .from("participants")
    .upsert({ room_id: id, user_id: user.id }, { onConflict: "room_id,user_id" });

  // Fetch participants with profiles
  const { data: participants } = await supabase
    .from("participants")
    .select("*, profile:profiles(username, avatar_url)")
    .eq("room_id", id);

  return (
    <RoomClient
      initialRoom={room}
      initialParticipants={participants ?? []}
      currentUserId={user.id}
      currentUserProfile={profile}
    />
  );
}

export async function generateMetadata({ params }: RoomPageProps) {
  const { id } = await params;
  return { title: `Room ${id.slice(0, 8)} – SongClash` };
}
