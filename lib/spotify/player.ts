/**
 * Spotify Web Playback SDK wrapper.
 *
 * The SDK is loaded from Spotify's CDN via a <script> tag injected at runtime.
 * Requires a Spotify Premium account.
 */

declare global {
  interface Window {
    Spotify: typeof Spotify;
    onSpotifyWebPlaybackSDKReady: () => void;
  }
}

export interface SpotifyPlayerOptions {
  accessToken: string;
  /** Called when Spotify cannot play a track (not found / region restricted) */
  onTrackUnavailable: (uri: string) => void;
  onError: (msg: string) => void;
  /** Called once the SDK player is ready and can accept play commands */
  onReady?: () => void;
}

export class SpotifyWebPlayer {
  private player: Spotify.Player | null = null;
  private deviceId: string | null = null;
  private opts: SpotifyPlayerOptions;
  private readyPromise: Promise<string>;
  private resolveReady!: (deviceId: string) => void;

  constructor(opts: SpotifyPlayerOptions) {
    this.opts = opts;
    this.readyPromise = new Promise((res) => (this.resolveReady = res));
    this.loadSDK();
  }

  private loadSDK() {
    if (window.Spotify) {
      this.initPlayer();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://sdk.scdn.co/spotify-player.js";
    script.async = true;
    document.body.appendChild(script);

    window.onSpotifyWebPlaybackSDKReady = () => this.initPlayer();
  }

  private initPlayer() {
    this.player = new window.Spotify.Player({
      name: "SongClash",
      getOAuthToken: (cb) => cb(this.opts.accessToken),
      volume: 0.8,
    });

    this.player.addListener("ready", ({ device_id }) => {
      this.deviceId = device_id;
      this.resolveReady(device_id);
      this.opts.onReady?.();
    });

    this.player.addListener("not_ready", ({ device_id }) => {
      console.warn("[Spotify] Device went offline:", device_id);
    });

    this.player.addListener("initialization_error", ({ message }) => {
      this.opts.onError(`Spotify init error: ${message}`);
    });

    this.player.addListener("authentication_error", ({ message }) => {
      this.opts.onError(`Spotify auth error: ${message}`);
    });

    this.player.addListener("account_error", ({ message }) => {
      this.opts.onError(
        `Spotify Premium required: ${message}`
      );
    });

    this.player.connect();
  }

  /** Resolves once the SDK is ready and returns the device ID. */
  async getDeviceId(): Promise<string> {
    return this.readyPromise;
  }

  /**
   * Start/resume playback of a Spotify track URI at a given position.
   * Uses the Web API (connect API) to transfer playback to this device.
   */
  async play(uri: string, positionMs = 0): Promise<void> {
    const deviceId = await this.getDeviceId();

    const res = await fetch(
      `https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${this.opts.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uris: [uri],
          position_ms: positionMs,
        }),
      }
    );

    if (res.status === 404 || res.status === 403) {
      // Track not available in region or not found
      this.opts.onTrackUnavailable(uri);
      return;
    }

    if (!res.ok && res.status !== 204) {
      const body = await res.json().catch(() => ({}));
      this.opts.onError(`Spotify play error ${res.status}: ${body?.error?.message}`);
    }
  }

  async pause(): Promise<void> {
    await this.player?.pause();
  }

  destroy(): void {
    this.player?.disconnect();
    this.player = null;
  }

  /** Update the access token (called after token refresh). */
  updateToken(token: string) {
    this.opts.accessToken = token;
  }
}
