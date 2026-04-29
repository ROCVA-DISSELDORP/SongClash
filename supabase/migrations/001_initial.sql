-- =============================================================
-- SongClash – Initial Schema Migration
-- =============================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------
-- PROFILES
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id                 UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username           TEXT        UNIQUE NOT NULL,
  avatar_url         TEXT,
  preferred_provider TEXT        NOT NULL DEFAULT 'spotify'
                                 CHECK (preferred_provider IN ('spotify', 'tidal')),
  -- Spotify tokens
  spotify_access_token   TEXT,
  spotify_refresh_token  TEXT,
  spotify_token_expires_at TIMESTAMPTZ,
  -- Tidal tokens
  tidal_access_token   TEXT,
  tidal_refresh_token  TEXT,
  tidal_token_expires_at TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all profiles"
  ON public.profiles FOR SELECT USING (TRUE);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- ---------------------------------------------------------------
-- ROOMS
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rooms (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id           UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status            TEXT        NOT NULL DEFAULT 'lobby'
                                CHECK (status IN ('lobby', 'playing', 'finished')),
  current_track_id  TEXT,                          -- Spotify URI or Tidal track ID
  current_track_meta JSONB,                        -- { title, artist, album, cover_url }
  start_timestamp   TIMESTAMPTZ,                   -- Server-forced sync moment
  round_number      INT         NOT NULL DEFAULT 0,
  max_rounds        INT         NOT NULL DEFAULT 10,
  round_duration_ms INT         NOT NULL DEFAULT 30000,
  playlist_id       TEXT,                          -- Spotify playlist / Tidal collection URI
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Rooms are publicly readable"
  ON public.rooms FOR SELECT USING (TRUE);

CREATE POLICY "Host can update room"
  ON public.rooms FOR UPDATE USING (auth.uid() = host_id);

CREATE POLICY "Authenticated users can create rooms"
  ON public.rooms FOR INSERT WITH CHECK (auth.uid() = host_id);

-- ---------------------------------------------------------------
-- PARTICIPANTS
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.participants (
  room_id    UUID    NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id    UUID    NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score      INT     NOT NULL DEFAULT 0,
  is_ready   BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants visible to all"
  ON public.participants FOR SELECT USING (TRUE);

CREATE POLICY "Users can join rooms (insert own)"
  ON public.participants FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own participation"
  ON public.participants FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can leave rooms"
  ON public.participants FOR DELETE USING (auth.uid() = user_id);

-- ---------------------------------------------------------------
-- GUESSES (audit log, prevents double-scoring)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guesses (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id     UUID        NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  round_number INT        NOT NULL,
  guessed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_correct  BOOLEAN     NOT NULL DEFAULT FALSE,
  UNIQUE (room_id, user_id, round_number)   -- one guess per player per round
);

ALTER TABLE public.guesses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Guesses visible to room participants"
  ON public.guesses FOR SELECT USING (TRUE);

CREATE POLICY "Users can insert own guesses"
  ON public.guesses FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ---------------------------------------------------------------
-- RPC: submit_guess
-- Awards a point to the FIRST correct guesser in a round.
-- Called by the client; idempotent thanks to the UNIQUE constraint.
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_guess(
  p_room_id     UUID,
  p_round_number INT,
  p_is_correct  BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id     UUID := auth.uid();
  v_room        public.rooms%ROWTYPE;
  v_already_won BOOLEAN := FALSE;
  v_new_score   INT;
BEGIN
  -- Validate room is currently playing
  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id AND status = 'playing';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'reason', 'room_not_active');
  END IF;

  -- Ensure round matches
  IF v_room.round_number <> p_round_number THEN
    RETURN jsonb_build_object('success', FALSE, 'reason', 'round_mismatch');
  END IF;

  -- Check if someone already scored in this round
  SELECT EXISTS(
    SELECT 1 FROM public.guesses
    WHERE room_id = p_room_id
      AND round_number = p_round_number
      AND is_correct = TRUE
  ) INTO v_already_won;

  IF v_already_won THEN
    -- Register the guess but award no point
    INSERT INTO public.guesses (room_id, user_id, round_number, is_correct)
    VALUES (p_room_id, v_user_id, p_round_number, FALSE)
    ON CONFLICT DO NOTHING;
    RETURN jsonb_build_object('success', FALSE, 'reason', 'already_scored');
  END IF;

  -- Record the correct guess
  INSERT INTO public.guesses (room_id, user_id, round_number, is_correct)
  VALUES (p_room_id, v_user_id, p_round_number, p_is_correct)
  ON CONFLICT DO NOTHING;

  IF p_is_correct THEN
    -- Increment score
    UPDATE public.participants
    SET score = score + 1
    WHERE room_id = p_room_id AND user_id = v_user_id
    RETURNING score INTO v_new_score;

    RETURN jsonb_build_object('success', TRUE, 'new_score', v_new_score);
  END IF;

  RETURN jsonb_build_object('success', FALSE, 'reason', 'incorrect');
END;
$$;

-- ---------------------------------------------------------------
-- Trigger: auto-create profile on signup
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'user_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------
-- Enable realtime on key tables
-- ---------------------------------------------------------------
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.participants;
ALTER PUBLICATION supabase_realtime ADD TABLE public.guesses;
