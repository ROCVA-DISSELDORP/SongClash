import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * API route called via navigator.sendBeacon when a player closes the tab.
 * Removes the participant from the room.
 */
export async function POST(request: NextRequest) {
  try {
    const { room_id, user_id } = await request.json() as { room_id: string; user_id: string };

    if (!room_id || !user_id) {
      return NextResponse.json({ error: "Missing params" }, { status: 400 });
    }

    const supabase = await createClient();

    await supabase
      .from("participants")
      .delete()
      .eq("room_id", room_id)
      .eq("user_id", user_id);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
