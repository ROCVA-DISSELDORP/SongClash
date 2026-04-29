import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pickTrackForRoom } from "@/lib/spotify/track-picker";

const lastSkipTimestamps = new Map<string, number>();

export async function POST(request: NextRequest) {
  try {
    const { room_id, track_id } = await request.json() as {
      room_id?: string;
      track_id?: string;
    };

    if (!room_id || !track_id) {
      return NextResponse.json({ error: "Missing params" }, { status: 400 });
    }

    const lastSkip = lastSkipTimestamps.get(room_id) ?? 0;
    if (Date.now() - lastSkip < 5000) {
      return NextResponse.json({ ok: true, skipped: false, reason: "rate_limited" });
    }
    lastSkipTimestamps.set(room_id, Date.now());

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: room } = await supabase
      .from("rooms")
      .select("current_track_id, host_id, status, playlist_id")
      .eq("id", room_id)
      .single();

    if (!room || room.status !== "playing" || room.current_track_id !== track_id) {
      return NextResponse.json({ ok: true, skipped: false });
    }

    const { count } = await supabase
      .from("participants")
      .select("*", { count: "exact", head: true })
      .eq("room_id", room_id)
      .eq("user_id", user.id);

    if (!count || count === 0) {
      return NextResponse.json({ error: "Not a participant" }, { status: 403 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("spotify_access_token")
      .eq("id", room.host_id)
      .single();

    const newTrack = await pickTrackForRoom(room.playlist_id ?? null, profile?.spotify_access_token ?? null);
    const startTime = new Date(Date.now() + 3000).toISOString();

    const { error: updateError } = await supabase
      .from("rooms")
      .update({
        current_track_id: newTrack.uri,
        current_track_meta: {
          title: newTrack.name,
          artist: newTrack.artists[0]?.name ?? "Onbekend",
          album: newTrack.album.name,
          cover_url: newTrack.album.images[0]?.url ?? null,
          duration_ms: newTrack.duration_ms,
        },
        start_timestamp: startTime,
      })
      .eq("id", room_id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, skipped: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
