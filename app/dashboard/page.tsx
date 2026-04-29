import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import CreateRoomButton from "@/components/room/CreateRoomButton";
import JoinRoomForm from "@/components/room/JoinRoomForm";
import { MOCK_PROFILE, MOCK_USER_ID } from "@/lib/mock/data";

export const metadata = { title: "Dashboard – SongClash" };

export default async function DashboardPage() {
  const skipAuth = process.env.NEXT_PUBLIC_SKIP_AUTH === "true";
  const userId = skipAuth ? MOCK_USER_ID : null;
  const profile = skipAuth ? MOCK_PROFILE : null;

  if (!skipAuth) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/auth/login");
  }

  return (
    <main className="min-h-screen bg-surface text-white p-6 max-w-2xl mx-auto">
      <header className="flex items-center justify-between mb-10">
        <Link href="/">
          <h1 className="text-2xl font-extrabold">
            <span className="text-white">Song</span>
            <span className="text-brand">Clash</span>
          </h1>
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-white/60 text-sm">
            {profile?.username ?? "demo_user"}
          </span>
          <SignOutButton />
        </div>
      </header>

      <section className="space-y-4">
        <h2 className="text-xl font-bold">Speel mee</h2>

        {/* Create room */}
        <CreateRoomButton userId={userId ?? MOCK_USER_ID} />

        {/* Join via link */}
        <div className="bg-surface-raised rounded-2xl p-6 space-y-3">
          <h3 className="font-semibold text-white/80">Room joinen</h3>
          <p className="text-sm text-white/50">
            Vraag de host om de invite-link te sturen, of plak hem hieronder.
          </p>
          <JoinRoomForm />
        </div>
      </section>
    </main>
  );
}

function SignOutButton() {
  return (
    <form action="/auth/signout" method="post">
      <button
        type="submit"
        className="text-sm text-white/40 hover:text-white transition-colors"
      >
        Uitloggen
      </button>
    </form>
  );
}
