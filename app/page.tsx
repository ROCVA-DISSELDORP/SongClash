import Link from "next/link";
import { redirect } from "next/navigation";

export default async function HomePage() {
  if (process.env.NEXT_PUBLIC_SKIP_AUTH !== "true") {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-surface text-white flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md space-y-8 animate-fade-in">
        {/* Logo */}
        <div>
          <h1 className="text-6xl font-extrabold tracking-tight">
            <span className="text-white">Song</span>
            <span className="text-brand">Clash</span>
          </h1>
          <p className="mt-3 text-white/60 text-lg">
            Real-time muziekquiz. Wie herkent het snelst?
          </p>
        </div>

        {/* Feature highlights */}
        <ul className="space-y-3 text-left">
          {[
            { icon: "🎵", text: "Speel met Spotify of Tidal" },
            { icon: "⚡", text: "Server-gesynchroniseerde afspeelstart – iedereen gelijk" },
            { icon: "🔗", text: "Uitnodiging via link, geen account vereist voor joinen" },
            { icon: "🏆", text: "Tot 4 spelers per room" },
          ].map(({ icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-white/70">
              <span className="text-2xl">{icon}</span>
              <span>{text}</span>
            </li>
          ))}
        </ul>

        <Link
          href="/auth/login"
          className="block w-full py-4 bg-brand hover:bg-brand-dark text-white font-bold text-lg rounded-2xl transition-colors"
        >
          Speel mee
        </Link>
      </div>
    </main>
  );
}
