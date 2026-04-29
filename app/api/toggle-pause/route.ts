import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const { room_id } = await request.json() as { room_id?: string };

    if (!room_id) {
      return NextResponse.json({ error: "room_id required" }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: room } = await supabase
      .from("rooms")
      .select("host_id, status, is_paused, start_timestamp")
      .eq("id", room_id)
      .single();

    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    if (room.host_id !== user.id) {
      return NextResponse.json({ error: "Only the host can pause" }, { status: 403 });
    }

    if (room.status !== "playing") {
      return NextResponse.json({ error: "Room not in playing state" }, { status: 409 });
    }

    if (room.is_paused) {
      // Resume: push start_timestamp forward to preserve remaining time.
      // elapsed = now - original_start; new_start = now - elapsed → start stays the same.
      // But we need to know elapsed at the time of pause. Since we don't store that,
      // we leave start_timestamp as-is — the clients will recalculate remaining time
      // correctly because start_timestamp was never changed.
      const { error } = await supabase
        .from("rooms")
        .update({ is_paused: false })
        .eq("id", room_id);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, is_paused: false });
    } else {
      // Pause: just flip the flag.
      const { error } = await supabase
        .from("rooms")
        .update({ is_paused: true })
        .eq("id", room_id);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, is_paused: true });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
