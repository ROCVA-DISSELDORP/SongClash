import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pickTrackForRoom } from "@/lib/spotify/track-picker";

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
      .select("*")
      .eq("id", room_id)
      .single();

    if (!room || room.host_id !== user.id) {
      return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    }

    const nextRound = room.round_number + 1;

    if (nextRound > room.max_rounds) {
      const { error: finishError } = await supabase
        .from("rooms")
        .update({ status: "finished" })
        .eq("id", room_id);

      if (finishError) {
        return NextResponse.json({ error: finishError.message }, { status: 400 });
      }

      return NextResponse.json({ finished: true });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("spotify_access_token")
      .eq("id", user.id)
      .single();

    const track = await pickTrackForRoom(room.playlist_id ?? null, profile?.spotify_access_token ?? null);
    const startTime = new Date(Date.now() + 3000).toISOString();

    const { error: updateError } = await supabase
      .from("rooms")
      .update({
        round_number: nextRound,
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

    return NextResponse.json({ ok: true, round: nextRound, start_timestamp: startTime });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
