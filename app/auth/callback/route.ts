import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Ensure next is a relative path to prevent open-redirect
      const safeNext = next.startsWith("/") ? next : "/dashboard";
      redirect(`${origin}${safeNext}`);
    }
  }

  redirect(`${origin}/auth/login?error=auth_failed`);
}
