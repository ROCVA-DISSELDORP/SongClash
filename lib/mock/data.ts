import { Profile, Room, Participant } from "@/types";

export const MOCK_USER_ID = "00000000-0000-0000-0000-000000000001";

export const MOCK_PROFILE: Profile = {
  id: MOCK_USER_ID,
  username: "demo_user",
  avatar_url: null,
  preferred_provider: "spotify",
  spotify_access_token: null,
  spotify_refresh_token: null,
  spotify_token_expires_at: null,
  tidal_access_token: null,
  tidal_refresh_token: null,
  tidal_token_expires_at: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export const MOCK_ROOM: Room = {
  id: "00000000-0000-0000-0000-000000000099",
  host_id: MOCK_USER_ID,
  status: "lobby",
  current_track_id: null,
  current_track_meta: null,
  start_timestamp: null,
  round_number: 0,
  max_rounds: 10,
  round_duration_ms: 30000,
  playlist_id: null,
  created_at: new Date().toISOString(),
};

export const MOCK_PARTICIPANTS: (Participant & {
  profile: Pick<Profile, "username" | "avatar_url">;
})[] = [
  {
    room_id: MOCK_ROOM.id,
    user_id: MOCK_USER_ID,
    score: 0,
    is_ready: false,
    joined_at: new Date().toISOString(),
    profile: { username: "demo_user", avatar_url: null },
  },
  {
    room_id: MOCK_ROOM.id,
    user_id: "00000000-0000-0000-0000-000000000002",
    score: 0,
    is_ready: true,
    joined_at: new Date().toISOString(),
    profile: { username: "alice", avatar_url: null },
  },
  {
    room_id: MOCK_ROOM.id,
    user_id: "00000000-0000-0000-0000-000000000003",
    score: 0,
    is_ready: false,
    joined_at: new Date().toISOString(),
    profile: { username: "bob_music", avatar_url: null },
  },
];
