// The music that goes with a disc. A track is found for the disc's mood (src/ai/mood.ts) through /api/music, which
// searches openly licensed music (CC0 and CC BY, from Jamendo through Openverse), and streams from the music site.
//  - It starts when you press Burn, keeps playing while the disc burns, while it waits on the desk and while it is
//    in the drive, and fades out when that disc comes out of the drive or another disc goes in.
//  - A disc remembers its mood and its track (in this browser), so putting it in again brings its music back.
//  - The player (MusicPlayer.tsx) can pause it, skip to another track of the same mood, change the volume, or close
//    it. Closing it keeps it off for that disc until you choose a track again.
// Nothing is sent to the music search except the mood's name.

import { useSyncExternalStore } from "react";
import { isMood, MOODS, type Mood, type Track } from "../ai/mood";

export interface MusicState {
  disc: string | null;
  mood: Mood | null;
  track: Track | null;
  playing: boolean;
  loading: boolean;
  /** a plain-English note when something didn't work */
  note: string;
  volume: number;
  /** seconds into the track, for the progress line */
  at: number;
}

const MEMORY = "stackyard:disc-music.v1";
const VOLUME = "stackyard:music-volume";
type Memory = Record<string, { mood: Mood; track?: Track; off?: boolean }>;

function readMemory(): Memory {
  try {
    const raw = JSON.parse(localStorage.getItem(MEMORY) || "{}") as Memory;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}
function writeMemory(m: Memory): void {
  try {
    localStorage.setItem(MEMORY, JSON.stringify(m));
  } catch {
    /* private mode */
  }
}
function readVolume(): number {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(VOLUME);
  } catch {
    /* private mode */
  }
  // (nothing saved yet must not read as 0, which would be silence)
  const v = raw === null || raw === "" ? NaN : Number(raw);
  return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.55;
}

class Music {
  state: MusicState = { disc: null, mood: null, track: null, playing: false, loading: false, note: "", volume: readVolume(), at: 0 };
  private audio: HTMLAudioElement | null = null;
  private lists = new Map<Mood, Promise<Track[]>>();
  private played = new Set<string>();
  private subs = new Set<() => void>();
  private fade: ReturnType<typeof setInterval> | null = null;
  /** sound turned off in the settings mutes music too */
  allowed: () => boolean = () => true;

  subscribe = (f: () => void) => (this.subs.add(f), () => void this.subs.delete(f));
  private set(p: Partial<MusicState>) {
    this.state = { ...this.state, ...p };
    this.subs.forEach((f) => f());
  }

  private el(): HTMLAudioElement {
    if (!this.audio) {
      const a = new Audio();
      // (no crossOrigin: the music site does not send CORS headers, and plain playback does not need them)
      a.preload = "auto";
      a.addEventListener("ended", () => void this.next());
      a.addEventListener("playing", () => this.set({ playing: true, loading: false, note: "" }));
      a.addEventListener("pause", () => this.set({ playing: false }));
      a.addEventListener("waiting", () => this.set({ loading: true }));
      a.addEventListener("timeupdate", () => Math.abs(a.currentTime - this.state.at) > 0.9 && this.set({ at: a.currentTime }));
      a.addEventListener("error", () => {
        // a track that won't load is skipped once; if the next one fails too, say so and stop
        if (this.state.track && !this.state.note) (this.set({ note: "That track wouldn't play. Trying another." }), void this.next());
        else this.set({ playing: false, loading: false, note: "The music isn't loading right now. Everything else works." });
      });
      this.audio = a;
    }
    return this.audio;
  }

  private tracks(mood: Mood): Promise<Track[]> {
    let p = this.lists.get(mood);
    if (!p) {
      p = fetch(`/api/music?mood=${mood}`)
        .then((r) => r.json())
        .then((j: { ok: boolean; tracks?: Track[] }) => (j.ok && Array.isArray(j.tracks) ? j.tracks : []))
        .catch(() => []);
      p.then((t) => t.length || this.lists.delete(mood));
      this.lists.set(mood, p);
    }
    return p;
  }

  /** Start fetching a mood's list ahead of time (while the person is still typing), so Burn starts music at once. */
  warm(mood: Mood): void {
    void this.tracks(mood);
  }

  private async pick(mood: Mood, avoid?: string): Promise<Track | null> {
    const list = await this.tracks(mood);
    if (!list.length) return null;
    const fresh = list.filter((t) => !this.played.has(t.id) && t.id !== avoid);
    const pool = fresh.length ? fresh : list.filter((t) => t.id !== avoid);
    const t = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))]!;
    this.played.add(t.id);
    return t;
  }

  private async playTrack(t: Track): Promise<void> {
    const a = this.el();
    this.stopFade();
    a.src = t.url;
    a.volume = 0;
    this.set({ track: t, loading: true, at: 0 });
    try {
      await a.play();
      this.fadeTo(this.state.volume, 900);
    } catch {
      // the browser wants a click first: the player shows a play button, and pressing it starts the music
      this.set({ playing: false, loading: false });
    }
  }

  /** Music for a disc: its remembered track, or a new one for its mood. Called on Burn and when a disc goes in. */
  async forDisc(disc: string, mood?: Mood): Promise<void> {
    const mem = readMemory()[disc];
    const m = mood ?? mem?.mood;
    // a mood from an old memory or a typo is ignored rather than trusted
    if (!m || !isMood(m) || !this.allowed()) return;
    if (this.state.disc === disc && this.state.track) {
      if (!this.state.playing && !mem?.off) void this.resume();
      return;
    }
    this.set({ disc, mood: m, note: "" });
    if (mem?.off) return this.set({ track: mem.track ?? null, playing: false });
    const t = mem?.track ?? (await this.pick(m));
    if (this.state.disc !== disc) return;
    if (!t) return this.set({ note: "No music found for this mood right now." });
    this.remember(disc, m, t);
    await this.playTrack(t);
  }

  /** The disc a burn was for now has its real key: carry the music over to it. */
  rename(from: string, to: string): void {
    const mem = readMemory();
    if (mem[from]) (mem[to] = mem[from]!), delete mem[from];
    writeMemory(mem);
    if (this.state.disc === from) this.set({ disc: to });
  }

  remember(disc: string, mood: Mood, track?: Track, off?: boolean): void {
    const mem = readMemory();
    mem[disc] = { mood, ...(track ? { track } : {}), ...(off ? { off: true } : {}) };
    writeMemory(mem);
  }
  moodOf(disc: string): Mood | null {
    const m = readMemory()[disc]?.mood;
    return isMood(m) ? m : null;
  }
  forget(disc: string): void {
    const mem = readMemory();
    delete mem[disc];
    writeMemory(mem);
    if (this.state.disc === disc) this.close(false);
  }

  async resume(): Promise<void> {
    const a = this.el();
    if (!this.state.track) return void (this.state.mood && this.state.disc && this.forDisc(this.state.disc, this.state.mood));
    if (!a.src) a.src = this.state.track.url;
    if (this.state.disc && this.state.mood) this.remember(this.state.disc, this.state.mood, this.state.track);
    try {
      a.volume = 0;
      await a.play();
      this.fadeTo(this.state.volume, 500);
    } catch {
      this.set({ note: "Press play to start the music." });
    }
  }
  pause(): void {
    this.fadeTo(0, 260, () => this.audio?.pause());
  }
  toggle(): void {
    if (this.state.playing) this.pause();
    else void this.resume();
  }
  async next(): Promise<void> {
    const m = this.state.mood;
    if (!m) return;
    const t = await this.pick(m, this.state.track?.id);
    if (!t) return this.set({ note: "No other track for this mood right now." });
    if (this.state.disc) this.remember(this.state.disc, m, t);
    this.set({ note: "" });
    await this.playTrack(t);
  }
  /** A different mood for this disc (from the player's mood menu). */
  async setMood(m: Mood): Promise<void> {
    if (!this.state.disc) return;
    this.set({ mood: m, note: "" });
    const t = await this.pick(m);
    if (!t) return this.set({ note: "No music found for this mood right now." });
    this.remember(this.state.disc, m, t);
    await this.playTrack(t);
  }
  setVolume(v: number): void {
    const vol = Math.max(0, Math.min(1, v));
    this.stopFade();
    if (this.audio) this.audio.volume = vol;
    try {
      localStorage.setItem(VOLUME, String(vol));
    } catch {
      /* ignore */
    }
    this.set({ volume: vol });
  }
  seek(seconds: number): void {
    if (this.audio && Number.isFinite(seconds)) (this.audio.currentTime = seconds), this.set({ at: seconds });
  }

  /** Close the player. With `keepOff`, this disc stays quiet next time too (until a track is chosen again). */
  close(keepOff = true): void {
    if (keepOff && this.state.disc && this.state.mood) this.remember(this.state.disc, this.state.mood, this.state.track ?? undefined, true);
    this.fadeTo(0, 400, () => {
      this.audio?.pause();
      this.audio?.removeAttribute("src");
      this.audio?.load();
    });
    this.set({ disc: null, track: null, playing: false, loading: false, note: "", at: 0 });
  }
  /** The disc came out of the drive, or another one went in: let this one's music go. */
  release(disc?: string): void {
    if (!this.state.disc || (disc && this.state.disc !== disc)) return;
    this.fadeTo(0, 900, () => {
      this.audio?.pause();
      this.audio?.removeAttribute("src");
    });
    this.set({ disc: null, track: null, playing: false, loading: false, note: "", at: 0 });
  }

  private stopFade() {
    if (this.fade) clearInterval(this.fade);
    this.fade = null;
  }
  private fadeTo(target: number, ms: number, then?: () => void) {
    const a = this.audio;
    if (!a) return then?.();
    this.stopFade();
    const from = a.volume;
    const t0 = performance.now();
    this.fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (target - from) * k * k * (3 - 2 * k)));
      if (k >= 1) (this.stopFade(), then?.());
    }, 30);
  }
}

export const music = new Music();
export const useMusic = (): MusicState => useSyncExternalStore(music.subscribe, () => music.state);
export const MOOD_LIST = Object.entries(MOODS).map(([k, v]) => ({ key: k as Mood, label: v.label }));
