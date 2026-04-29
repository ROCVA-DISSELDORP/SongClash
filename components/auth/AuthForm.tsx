"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MusicProvider } from "@/types";

interface AuthFormProps {
  redirectTo?: string;
}

export default function AuthForm({ redirectTo = "/dashboard" }: AuthFormProps) {
  const supabase = createClient();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { user_name: username },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${redirectTo}`,
        },
      });
      if (error) {
        setError(error.message);
      } else {
        setMessage("Controleer je e-mail voor een bevestigingslink.");
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setError(error.message);
      } else {
        window.location.href = redirectTo;
      }
    }

    setLoading(false);
  };

  const handleOAuth = async (provider: MusicProvider) => {
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: provider === "spotify" ? "spotify" : "twitter", // Tidal uses custom OIDC
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${redirectTo}`,
        scopes:
          provider === "spotify"
            ? "streaming user-read-playback-state user-modify-playback-state user-read-currently-playing user-read-email user-read-private user-library-read"
            : undefined,
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md space-y-6">
      {/* OAuth buttons */}
      <div className="space-y-3">
        <button
          onClick={() => handleOAuth("spotify")}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-[#1DB954] hover:bg-[#1aa34a] text-black font-semibold rounded-xl transition-colors disabled:opacity-60"
        >
          <SpotifyIcon />
          Doorgaan met Spotify
        </button>
      </div>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-white/10" />
        </div>
        <div className="relative text-center text-sm text-white/40">
          of via e-mail
        </div>
      </div>

      {/* Email form */}
      <form onSubmit={handleEmailAuth} className="space-y-4">
        {mode === "signup" && (
          <div>
            <label className="block text-sm font-medium text-white/70 mb-1">
              Gebruikersnaam
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              maxLength={20}
              pattern="[a-zA-Z0-9_]+"
              placeholder="jouw_naam"
              className="w-full px-4 py-3 bg-surface-raised border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-brand transition-colors"
            />
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-white/70 mb-1">
            E-mailadres
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="jij@example.com"
            className="w-full px-4 py-3 bg-surface-raised border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-brand transition-colors"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-white/70 mb-1">
            Wachtwoord
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            placeholder="••••••••"
            className="w-full px-4 py-3 bg-surface-raised border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-brand transition-colors"
          />
        </div>

        {error && (
          <p className="text-red-400 text-sm bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        {message && (
          <p className="text-green-400 text-sm bg-green-400/10 border border-green-400/20 rounded-lg px-3 py-2">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-brand hover:bg-brand-dark font-semibold rounded-xl transition-colors disabled:opacity-60"
        >
          {loading ? "Even wachten…" : mode === "login" ? "Inloggen" : "Account aanmaken"}
        </button>
      </form>

      <p className="text-center text-sm text-white/50">
        {mode === "login" ? "Nog geen account? " : "Al een account? "}
        <button
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setError(null);
            setMessage(null);
          }}
          className="text-brand-light hover:underline"
        >
          {mode === "login" ? "Registreer" : "Inloggen"}
        </button>
      </p>
    </div>
  );
}

function SpotifyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
    </svg>
  );
}
