-- Add is_paused flag to rooms.
-- When true: music is paused for all clients and the round timer is suspended.
-- On resume, start_timestamp is updated so remaining round time is preserved.
ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS is_paused BOOLEAN NOT NULL DEFAULT FALSE;
