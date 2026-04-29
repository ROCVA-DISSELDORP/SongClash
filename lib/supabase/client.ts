import { createBrowserClient } from "@supabase/ssr";

// Singleton – createBrowserClient checks localStorage at init time,
// so we must never call it during SSR (typeof window === 'undefined').
let _client: ReturnType<typeof createBrowserClient> | null = null;

export function createClient() {
  if (typeof window === "undefined") {
    // Return null during SSR. All real usages are inside useEffect / event
    // handlers which never execute server-side.
    return null as unknown as ReturnType<typeof createBrowserClient>;
  }
  if (!_client) {
    _client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
  }
  return _client;
}
