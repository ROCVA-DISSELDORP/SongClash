import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import RoomClient from "@/components/room/RoomClient";
import { MOCK_PROFILE, MOCK_PARTICIPANTS, MOCK_ROOM, MOCK_USER_ID } from "@/lib/mock/data";

interface RoomPageProps {
  params: Promise<{ id: string }>;
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { id } = await params;
  const skipAuth = process.env.NEXT_PUBLIC_SKIP_AUTH === "true";

  if (skipAuth) {
    // Show lobby preview with mock data
    const mockRoom = { ...MOCK_ROOM, id };
    return (
      <RoomClient
        initialRoom={mockRoom}
        initialParticipants={MOCK_PARTICIPANTS.map((p) => ({ ...p, room_id: id }))}
        currentUserId={MOCK_USER_ID}
        currentUserProfile={MOCK_PROFILE}
      />
    );
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/auth/login?redirect=/room/${id}`);
  }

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

  // Fetch current user profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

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
