-- Add skip_votes array to rooms
-- Contains the user IDs of players who have voted to skip the current track.
-- Reset to [] whenever a new track starts.
ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS skip_votes JSONB NOT NULL DEFAULT '[]'::jsonb;
