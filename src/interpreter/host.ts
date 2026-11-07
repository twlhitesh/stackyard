// Everything with side effects the browser (or a test) has to provide.

export interface FindMatch {
  cardId: number;
  partId: number;
  start: number;
  end: number;
}

export interface Host {
  /** Called often while scripts run. Yields to the page and may throw to stop the Run. */
  tick(): Promise<void>;
  answer(text: string, buttons: string[]): Promise<string>;
  /** Returns null when the person pressed Cancel. */
  ask(question: string, dflt: string): Promise<string | null>;
  beep(times: number): void;
  play(sound: string): Promise<void>;
  wait(ms: number): Promise<void>;
  visualEffect(effect: string, speed: string): void;
  lockScreen(): void;
  unlockScreen(effect?: string): void;
  cardChanged(cardId: number): void;
  showFind(match: FindMatch | null): void;
  messageBox(text: string): void;
  /** Called after a script changes the stack, so the UI can redraw and save. */
  stackChanged(): void;
}

export const SOUND_NAMES = ["boing", "click", "creak", "chime", "ghost", "knock", "thud", "zap"];

/** Used by the Validator and tests: dialogs answer themselves and nothing waits. */
export class HeadlessHost implements Host {
  sounds: string[] = [];
  beeps = 0;
  messages: string[] = [];
  effects: string[] = [];
  ticks = 0;
  async tick(): Promise<void> {
    this.ticks++;
  }
  async answer(_text: string, buttons: string[]): Promise<string> {
    return buttons[0] ?? "OK";
  }
  async ask(_q: string, dflt: string): Promise<string | null> {
    return dflt;
  }
  beep(times: number): void {
    this.beeps += times;
  }
  async play(sound: string): Promise<void> {
    this.sounds.push(sound);
  }
  async wait(): Promise<void> {}
  visualEffect(effect: string, speed: string): void {
    this.effects.push(`${effect} ${speed}`.trim());
  }
  lockScreen(): void {}
  unlockScreen(): void {}
  cardChanged(): void {}
  showFind(): void {}
  messageBox(text: string): void {
    this.messages.push(text);
  }
  stackChanged(): void {}
}
