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

    // Verify the user is a participant
    const { count } = await supabase
      .from("participants")
      .select("*", { count: "exact", head: true })
      .eq("room_id", room_id)
      .eq("user_id", user.id);

    if (!count || count === 0) {
      return NextResponse.json({ error: "Not a participant" }, { status: 403 });
    }

    const { data: room } = await supabase
      .from("rooms")
      .select("status, host_id, playlist_id, skip_votes, current_track_id")
      .eq("id", room_id)
      .single();

    if (!room || room.status !== "playing") {
      return NextResponse.json({ error: "Room not in playing state" }, { status: 409 });
    }

    const currentVotes: string[] = Array.isArray(room.skip_votes) ? room.skip_votes : [];

    // Don't add duplicate votes
    if (currentVotes.includes(user.id)) {
      return NextResponse.json({ ok: true, already_voted: true, votes: currentVotes });
    }

    const newVotes = [...currentVotes, user.id];

    // Get total participant count
    const { count: totalParticipants } = await supabase
      .from("participants")
      .select("*", { count: "exact", head: true })
      .eq("room_id", room_id);

    const needed = totalParticipants ?? 1;
    const shouldSkip = newVotes.length >= needed;

    if (shouldSkip) {
      // All players voted — pick a new track and reset votes
      const { data: profile } = await supabase
        .from("profiles")
        .select("spotify_access_token")
        .eq("id", room.host_id)
        .single();

      const newTrack = await pickTrackForRoom(
        room.playlist_id ?? null,
        profile?.spotify_access_token ?? null
      );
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
          skip_votes: [],
        })
        .eq("id", room_id);

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 400 });
      }

      return NextResponse.json({ ok: true, skipped: true, votes: newVotes });
    }

    // Not enough votes yet — just record the vote
    const { error: voteError } = await supabase
      .from("rooms")
      .update({ skip_votes: newVotes })
      .eq("id", room_id);

    if (voteError) {
      return NextResponse.json({ error: voteError.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, skipped: false, votes: newVotes, needed });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
