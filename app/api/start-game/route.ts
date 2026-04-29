import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pickTrackForRoom } from "@/lib/spotify/track-picker";

export async function POST(request: NextRequest) {
  try {
    const { room_id, playlist_id } = await request.json() as { room_id?: string; playlist_id?: string };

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
      .select("*")
      .eq("id", room_id)
      .single();

    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    if (room.host_id !== user.id) {
      return NextResponse.json({ error: "Only the host can start the game" }, { status: 403 });
    }

    if (room.status !== "lobby") {
      return NextResponse.json({ error: "Room is not in lobby state" }, { status: 409 });
    }

    const { count } = await supabase
      .from("participants")
      .select("*", { count: "exact", head: true })
      .eq("room_id", room_id);

    if (!count || count < 1) {
      return NextResponse.json({ error: "Need at least 1 player" }, { status: 400 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("spotify_access_token")
      .eq("id", user.id)
      .single();

    const resolvedPlaylistId = playlist_id ?? null;
    const track = await pickTrackForRoom(resolvedPlaylistId, profile?.spotify_access_token ?? null);
    const startTime = new Date(Date.now() + 3000).toISOString();

    const { error: updateError } = await supabase
      .from("rooms")
      .update({
        status: "playing",
        round_number: 1,
        playlist_id: resolvedPlaylistId,
        skip_votes: [],
        current_track_id: track.uri,
        current_track_meta: {
          title: track.name,
          artist: track.artists[0]?.name ?? "Onbekend",
          album: track.album.name,
          cover_url: track.album.images[0]?.url ?? null,
          duration_ms: track.duration_ms,
        },
        start_timestamp: startTime,
      })
      .eq("id", room_id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, start_timestamp: startTime });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}