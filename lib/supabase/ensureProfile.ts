import type { User } from "@supabase/supabase-js";

type ProfileRecord = {
  id: string;
  username: string;
  avatar_url: string | null;
  preferred_provider: "spotify" | "tidal";
  spotify_access_token: string | null;
  spotify_refresh_token: string | null;
  spotify_token_expires_at: string | null;
  tidal_access_token: string | null;
  tidal_refresh_token: string | null;
  tidal_token_expires_at: string | null;
  created_at: string;
  updated_at: string;
};

function buildUsername(user: User) {
  const metadataName = user.user_metadata?.user_name;
  const emailName = user.email?.split("@")[0];
  const baseName = String(metadataName || emailName || "player")
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .slice(0, 20)
    .replace(/^_+|_+$/g, "");

  if (baseName.length >= 3) {
    return baseName;
  }

  return `player_${user.id.replace(/-/g, "").slice(0, 8)}`;
}

export async function ensureProfile(supabase: any, user: User) {
  const { data: existingProfile, error: existingError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existingProfile) {
    return existingProfile;
  }

  const { data: newProfile, error: insertError } = await supabase
    .from("profiles")
    .insert({
      id: user.id,
      username: buildUsername(user),
      avatar_url: user.user_metadata?.avatar_url ?? null,
    })
    .select("*")
    .single();

  if (insertError) {
    if (insertError.message.includes("profiles_pkey")) {
      const { data: concurrentProfile, error: concurrentError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (concurrentError) {
        throw new Error(concurrentError.message);
      }

      return concurrentProfile;
    }

    throw new Error(insertError.message);
  }

  if (!newProfile) {
    throw new Error("Profile could not be created.");
  }

  return newProfile;
}