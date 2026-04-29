/**
 * Shared Spotify track-picking utilities used by API routes.
 */

export interface SpotifyTrack {
  uri: string;
  name: string;
  artists: { name: string }[];
  album: { name: string; images: { url: string }[] };
  duration_ms: number;
}

const fallbackTracks: SpotifyTrack[] = [
  {
    uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
    name: "Never Gonna Give You Up",
    artists: [{ name: "Rick Astley" }],
    album: { name: "Whenever You Need Somebody", images: [] },
    duration_ms: 213573,
  },
  {
    uri: "spotify:track:0VjIjW4GlUZAMYd2vXMi3b",
    name: "Blinding Lights",
    artists: [{ name: "The Weeknd" }],
    album: { name: "After Hours", images: [] },
    duration_ms: 200040,
  },
  {
    uri: "spotify:track:7qiZfU4dY1lWllzX7mPBI3",
    name: "Shape of You",
    artists: [{ name: "Ed Sheeran" }],
    album: { name: "Divide", images: [] },
    duration_ms: 233713,
  },
  {
    uri: "spotify:track:1jDJFeK9x3OZboIAHsY9k2",
    name: "Sicko Mode",
    artists: [{ name: "Travis Scott" }],
    album: { name: "ASTROWORLD", images: [] },
    duration_ms: 312820,
  },
  {
    uri: "spotify:track:60nZcImufyMA1MKQY3dcCH",
    name: "Watermelon Sugar",
    artists: [{ name: "Harry Styles" }],
    album: { name: "Fine Line", images: [] },
    duration_ms: 174000,
  },
  {
    uri: "spotify:track:2takcwOaAZWiXM5dyBiunZ",
    name: "Anti-Hero",
    artists: [{ name: "Taylor Swift" }],
    album: { name: "Midnights", images: [] },
    duration_ms: 200690,
  },
  {
    uri: "spotify:track:3n3Ppam7vgaVa1iaRUIOKE",
    name: "Mr. Brightside",
    artists: [{ name: "The Killers" }],
    album: { name: "Hot Fuss", images: [] },
    duration_ms: 222773,
  },
  {
    uri: "spotify:track:6DCZcSspjsKoFjzjrWoCdn",
    name: "God's Plan",
    artists: [{ name: "Drake" }],
    album: { name: "Scorpion", images: [] },
    duration_ms: 198973,
  },
];

export function getFallbackTrack(): SpotifyTrack {
  return fallbackTracks[Math.floor(Math.random() * fallbackTracks.length)];
}

/** Fetch a random track from a Spotify playlist by ID. */
export async function pickTrackFromPlaylist(
  playlistId: string,
  spotifyToken: string
): Promise<SpotifyTrack> {
  // Get total track count first
  const infoRes = await fetch(
    `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}?fields=tracks.total`,
    { headers: { Authorization: `Bearer ${spotifyToken}` } }
  );

  if (!infoRes.ok) return getFallbackTrack();

  const info = await infoRes.json() as { tracks?: { total?: number } };
  const total = info.tracks?.total ?? 0;
  if (!total) return getFallbackTrack();

  // Pick a random page
  const offset = Math.floor(Math.random() * Math.min(total, 400));
  const tracksRes = await fetch(
    `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=50&offset=${offset}&fields=items(track(uri,name,artists(name),album(name,images),duration_ms))`,
    { headers: { Authorization: `Bearer ${spotifyToken}` } }
  );

  if (!tracksRes.ok) return getFallbackTrack();

  const data = await tracksRes.json() as { items?: { track?: SpotifyTrack }[] };
  const valid = (data.items ?? []).filter((i) => i.track?.uri);
  if (!valid.length) return getFallbackTrack();

  return valid[Math.floor(Math.random() * valid.length)].track!;
}

/** Pick a track, preferring the playlist if provided. Falls back to saved tracks, then hardcoded. */
export async function pickTrackForRoom(
  playlistId: string | null | undefined,
  spotifyToken: string | null | undefined
): Promise<SpotifyTrack> {
  if (!spotifyToken) return getFallbackTrack();

  if (playlistId) {
    return pickTrackFromPlaylist(playlistId, spotifyToken);
  }

  // Fall back to user's saved tracks (may require user-library-read scope)
  const offset = Math.floor(Math.random() * 200);
  const res = await fetch(
    `https://api.spotify.com/v1/me/tracks?limit=50&offset=${offset}`,
    { headers: { Authorization: `Bearer ${spotifyToken}` } }
  );

  if (!res.ok) return getFallbackTrack();

  const data = await res.json() as { items?: { track: SpotifyTrack }[] };
  if (!data.items?.length) return getFallbackTrack();

  return data.items[Math.floor(Math.random() * data.items.length)].track;
}
