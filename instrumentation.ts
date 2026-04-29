export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Next.js 15 dev mode passes `--localstorage-file` to Node.js which injects
    // a broken globalThis.localStorage stub (has setItem/removeItem but NOT getItem).
    // @supabase/auth-js calls supportsLocalStorage() which tests setItem/removeItem
    // (passes), then later calls getItem on the same object (crashes).
    // Replace the stub with a proper in-memory implementation.
    const ls = globalThis.localStorage as unknown as Record<string, unknown> | undefined;
    if (ls !== undefined && typeof ls.getItem !== "function") {
      const store = new Map<string, string>();
      Object.defineProperty(globalThis, "localStorage", {
        value: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => { store.set(key, value); },
          removeItem: (key: string) => { store.delete(key); },
          clear: () => { store.clear(); },
          get length() { return store.size; },
          key: (index: number) => [...store.keys()][index] ?? null,
        } satisfies Storage,
        writable: true,
        configurable: true,
      });
    }
  }
}
