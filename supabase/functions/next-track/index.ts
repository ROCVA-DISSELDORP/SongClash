// Supabase Edge Function: next-track
// Called after a round ends. Picks the next track and advances round_number.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

    const { room_id } = await req.json() as { room_id: string };

    const { data: room } = await supabase
      .from("rooms")
      .select("*")
      .eq("id", room_id)
      .single();

    if (!room || room.host_id !== user.id) {
      return Response.json({ error: "Not allowed" }, { status: 403, headers: corsHeaders });
    }

    const nextRound = room.round_number + 1;

    // Check if game is over
    if (nextRound > room.max_rounds) {
      await supabase
        .from("rooms")
        .update({ status: "finished" })
        .eq("id", room_id);
      return Response.json({ finished: true }, { headers: corsHeaders });
    }

    // Pick a new track
    const { data: profile } = await supabase
      .from("profiles")
      .select("spotify_access_token")
      .eq("id", user.id)
      .single();

    const track = await pickRandomTrack(profile?.spotify_access_token ?? null);
    const startTime = new Date(Date.now() + 3000).toISOString();

    await supabase
      .from("rooms")
      .update({
        round_number: nextRound,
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

    return Response.json({ ok: true, round: nextRound }, { headers: corsHeaders });
  } catch (err) {
    console.error("[next-track]", err);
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
