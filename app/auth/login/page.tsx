import AuthForm from "@/components/auth/AuthForm";
import Link from "next/link";

export const metadata = { title: "Inloggen – SongClash" };

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; error?: string }>;
}) {
  return (
    <main className="min-h-screen bg-surface flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-10">
          <Link href="/" className="inline-block">
            <h1 className="text-4xl font-extrabold tracking-tight">
              <span className="text-white">Song</span>
              <span className="text-brand">Clash</span>
            </h1>
          </Link>
          <p className="mt-2 text-white/50 text-sm">
            Wie herkent het snelst?
          </p>
        </div>

        <AuthForm />
      </div>
    </main>
  );
}
