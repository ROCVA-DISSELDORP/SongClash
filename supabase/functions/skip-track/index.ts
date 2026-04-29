// Supabase Edge Function: skip-track
// Called by a client when the music SDK returns a 404/region-restriction error.
// Picks a new track and pushes it to all clients immediately.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Prevent flooding: minimum 5 s between skips per room
const lastSkipTimestamps = new Map<string, number>();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const { room_id, track_id } = await req.json() as {
      room_id: string;
      track_id: string;
    };

    if (!room_id || !track_id) {
      return Response.json({ error: "Missing params" }, { status: 400, headers: corsHeaders });
    }

    // Rate-limit skips per room
    const lastSkip = lastSkipTimestamps.get(room_id) ?? 0;
    if (Date.now() - lastSkip < 5000) {
      return Response.json({ ok: true, skipped: false, reason: "rate_limited" }, { headers: corsHeaders });
    }
    lastSkipTimestamps.set(room_id, Date.now());

    // Verify the track_id still matches the room's current track
    const { data: room } = await supabase
      .from("rooms")
      .select("current_track_id, host_id, round_number, status")
      .eq("id", room_id)
      .single();

    if (!room || room.status !== "playing" || room.current_track_id !== track_id) {
      // Track already changed – skip is stale
      return Response.json({ ok: true, skipped: false }, { headers: corsHeaders });
    }

    // Verify caller is a participant
    const { count } = await supabase
      .from("participants")
      .select("*", { count: "exact", head: true })
      .eq("room_id", room_id)
      .eq("user_id", user.id);

    if (!count || count === 0) {
      return Response.json({ error: "Not a participant" }, { status: 403, headers: corsHeaders });
    }

    // Get host's Spotify token
    const { data: profile } = await supabase
      .from("profiles")
      .select("spotify_access_token")
      .eq("id", room.host_id)
      .single();

    const newTrack = await pickRandomTrack(profile?.spotify_access_token ?? null);
    const startTime = new Date(Date.now() + 3000).toISOString();

    await supabase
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

    return Response.json({ ok: true, skipped: true }, { headers: corsHeaders });
  } catch (err) {
    console.error("[skip-track]", err);
    return Response.json({ error: "Internal error" }, { status: 500, headers: corsHeaders });
  }
});

interface SpotifyTrack {
  uri: string;
  name: string;
  artists: { name: string }[];
  album: { name: string; images: { url: string }[] };
  duration_ms: number;
}

async function pickRandomTrack(spotifyToken: string | null): Promise<SpotifyTrack> {
  if (!spotifyToken) {
    return {
      uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
      name: "Never Gonna Give You Up",
      artists: [{ name: "Rick Astley" }],
      album: { name: "Whenever You Need Somebody", images: [] },
      duration_ms: 213573,
    };
  }

  const offset = Math.floor(Math.random() * 200);
  const res = await fetch(
    `https://api.spotify.com/v1/me/tracks?limit=50&offset=${offset}`,
    { headers: { Authorization: `Bearer ${spotifyToken}` } }
  );

  if (!res.ok) throw new Error(`Spotify API error: ${res.status}`);

  const data = await res.json() as { items: { track: SpotifyTrack }[] };
  if (!data.items?.length) throw new Error("No tracks found");

  return data.items[Math.floor(Math.random() * data.items.length)].track;
}
