// ---------------------------------------------------------------
// SongClash – Shared TypeScript types
// ---------------------------------------------------------------

export type MusicProvider = "spotify" | "tidal";

export type RoomStatus = "lobby" | "playing" | "finished";

// ---------------------------------------------------------------
// Database row shapes (mirror the DB schema)
// ---------------------------------------------------------------

export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  preferred_provider: MusicProvider;
  spotify_access_token: string | null;
  spotify_refresh_token: string | null;
  spotify_token_expires_at: string | null;
  tidal_access_token: string | null;
  tidal_refresh_token: string | null;
  tidal_token_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TrackMeta {
  title: string;
  artist: string;
  album: string;
  cover_url: string | null;
  duration_ms: number;
}

export interface Room {
  id: string;
  host_id: string;
  status: RoomStatus;
  current_track_id: string | null;
  current_track_meta: TrackMeta | null;
  start_timestamp: string | null;
  round_number: number;
  max_rounds: number;
  round_duration_ms: number;
  playlist_id: string | null;
  skip_votes: string[];
  is_paused: boolean;
  created_at: string;
}

export interface Participant {
  room_id: string;
  user_id: string;
  score: number;
  is_ready: boolean;
  joined_at: string;
  // Joined from profiles
  profile?: Pick<Profile, "username" | "avatar_url">;
}

export interface Guess {
  id: string;
  room_id: string;
  user_id: string;
  round_number: number;
  guessed_at: string;
  is_correct: boolean;
}

// ---------------------------------------------------------------
// App-level state shapes
// ---------------------------------------------------------------

export interface RoomWithParticipants extends Room {
  participants: (Participant & { profile: Pick<Profile, "username" | "avatar_url"> })[];
}

export interface GuessResult {
  success: boolean;
  reason?: "already_scored" | "round_mismatch" | "room_not_active" | "incorrect";
  new_score?: number;
}

// ---------------------------------------------------------------
// Music player abstractions
// ---------------------------------------------------------------

export interface PlayerState {
  isReady: boolean;
  isPlaying: boolean;
  trackId: string | null;
  positionMs: number;
  error: string | null;
}

export interface MusicPlayerAPI {
  provider: MusicProvider;
  play(trackId: string, positionMs?: number): Promise<void>;
  pause(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  getState(): Promise<PlayerState>;
  destroy(): void;
}

// ---------------------------------------------------------------
// Realtime event payloads
// ---------------------------------------------------------------

export type RealtimeRoomPayload =
  | { event: "room_updated"; room: Room }
  | { event: "participant_joined"; participant: Participant }
  | { event: "participant_left"; user_id: string }
  | { event: "score_updated"; user_id: string; score: number }
  | { event: "track_skipped"; reason: string };
