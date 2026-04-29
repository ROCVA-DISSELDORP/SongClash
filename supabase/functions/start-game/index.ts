// Supabase Edge Function: start-game
// Validates the request, picks the first track and sets start_timestamp.
// Deno runtime – no node_modules needed.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SpotifyTrack {
  uri: string;
  name: string;
  artists: { name: string }[];
  album: { name: string; images: { url: string }[] };
  duration_ms: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Authenticate the requesting user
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

    const { room_id } = await req.json() as { room_id: string };
    if (!room_id) {
      return Response.json({ error: "room_id required" }, { status: 400, headers: corsHeaders });
    }

    // Fetch room and verify caller is host
    const { data: room } = await supabase
      .from("rooms")
      .select("*")
      .eq("id", room_id)
      .single();

    if (!room) {
      return Response.json({ error: "Room not found" }, { status: 404, headers: corsHeaders });
    }
    if (room.host_id !== user.id) {
      return Response.json({ error: "Only the host can start the game" }, { status: 403, headers: corsHeaders });
    }
    if (room.status !== "lobby") {
      return Response.json({ error: "Room is not in lobby state" }, { status: 409, headers: corsHeaders });
    }

    // Count participants
    const { count } = await supabase
      .from("participants")
      .select("*", { count: "exact", head: true })
      .eq("room_id", room_id);

    if (!count || count < 2) {
      return Response.json({ error: "Need at least 2 players" }, { status: 400, headers: corsHeaders });
    }

    // Fetch host's Spotify token to pick a track
    const { data: profile } = await supabase
      .from("profiles")
      .select("spotify_access_token, preferred_provider")
      .eq("id", user.id)
      .single();

    const track = await pickRandomTrack(profile?.spotify_access_token ?? null);

    // Set start_timestamp 3 seconds in the future (gives clients time to prepare)
    const startTime = new Date(Date.now() + 3000).toISOString();

    await supabase
      .from("rooms")
      .update({
        status: "playing",
        round_number: 1,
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

    return Response.json({ ok: true, start_timestamp: startTime }, { headers: corsHeaders });
  } catch (err) {
    console.error("[start-game]", err);
    return Response.json({ error: "Internal error" }, { status: 500, headers: corsHeaders });
  }
});

/**
 * Picks a random track from the user's saved tracks.
 * Falls back to a hardcoded popular track URI if no token is available.
 */
async function pickRandomTrack(spotifyToken: string | null): Promise<SpotifyTrack> {
  if (!spotifyToken) {
    // Fallback: a well-known track
    return {
      uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
      name: "Never Gonna Give You Up",
      artists: [{ name: "Rick Astley" }],
      album: { name: "Whenever You Need Somebody", images: [] },
      duration_ms: 213573,
    };
  }

  // Fetch a random page of saved tracks (up to 50 per page)
  const offset = Math.floor(Math.random() * 200);
  const res = await fetch(
    `https://api.spotify.com/v1/me/tracks?limit=50&offset=${offset}`,
    { headers: { Authorization: `Bearer ${spotifyToken}` } }
  );

  if (!res.ok) {
    throw new Error(`Spotify API error: ${res.status}`);
  }

  const data = await res.json() as { items: { track: SpotifyTrack }[] };
  if (!data.items?.length) throw new Error("No saved tracks found");

  const item = data.items[Math.floor(Math.random() * data.items.length)];
  return item.track;
}
