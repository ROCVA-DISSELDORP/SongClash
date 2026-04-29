import { createClient } from "@/lib/supabase/server";
import { ensureProfile } from "../../../lib/supabase/ensureProfile";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const user = data.user;
      const session = data.session;

      if (user) {
        await ensureProfile(supabase, user);

        const provider = user.app_metadata?.provider ?? user.identities?.[0]?.provider;
        const providerToken = session?.provider_token ?? null;
        const providerRefreshToken = session?.provider_refresh_token ?? null;

        if (provider === "spotify" && providerToken) {
          await supabase
            .from("profiles")
            .update({
              preferred_provider: "spotify",
              spotify_access_token: providerToken,
              spotify_refresh_token: providerRefreshToken,
            })
            .eq("id", user.id);
        }

        if (provider === "tidal" && providerToken) {
          await supabase
            .from("profiles")
            .update({
              preferred_provider: "tidal",
              tidal_access_token: providerToken,
              tidal_refresh_token: providerRefreshToken,
            })
            .eq("id", user.id);
        }
      }

      // Ensure next is a relative path to prevent open-redirect
      const safeNext = next.startsWith("/") ? next : "/dashboard";
      redirect(`${origin}${safeNext}`);
    }
  }

  redirect(`${origin}/auth/login?error=auth_failed`);
}
