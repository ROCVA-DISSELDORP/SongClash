/**
 * Tidal Web Playback wrapper.
 *
 * Tidal's official web SDK (@tidal-music/web-playback) is still evolving.
 * This module wraps it behind a stable interface so the rest of the app
 * is not affected if the underlying SDK API changes.
 *
 * Install: npm install @tidal-music/web-playback
 */

export interface TidalPlayerOptions {
  accessToken: string;
  onTrackUnavailable: (trackId: string) => void;
  onError: (msg: string) => void;
}

export class TidalWebPlayer {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private sdk: any = null;
  private opts: TidalPlayerOptions;
  private ready = false;

  constructor(opts: TidalPlayerOptions) {
    this.opts = opts;
    this.init();
  }

  private async init() {
    try {
      // Dynamic import via a string expression prevents TypeScript from resolving
      // the module at compile time. The package must be installed at runtime.
      const pkg = "@tidal-music/web-playback";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { TidalPlayer } = await (Function("p", "return import(p)")(pkg) as Promise<any>);
      this.sdk = new TidalPlayer({
        accessToken: this.opts.accessToken,
      });

      this.sdk.on("error", (err: { message: string }) => {
        this.opts.onError(`Tidal error: ${err.message}`);
      });

      await this.sdk.ready();
      this.ready = true;
    } catch (e) {
      this.opts.onError(`Tidal SDK could not be loaded: ${String(e)}`);
    }
  }

  async play(trackId: string, positionMs = 0): Promise<void> {
    if (!this.ready || !this.sdk) {
      this.opts.onError("Tidal player is not ready yet.");
      return;
    }

    try {
      await this.sdk.load({ trackId, positionMs });
      await this.sdk.play();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("404") || msg.includes("unavailable")) {
        this.opts.onTrackUnavailable(trackId);
      } else {
        this.opts.onError(`Tidal play error: ${msg}`);
      }
    }
  }

  async pause(): Promise<void> {
    await this.sdk?.pause();
  }

  destroy(): void {
    this.sdk?.destroy?.();
    this.sdk = null;
  }

  updateToken(token: string) {
    this.opts.accessToken = token;
    this.sdk?.updateToken?.(token);
  }
}
