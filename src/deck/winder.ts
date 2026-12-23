// The movement of the tape. Positions are days from the beginning of the tape; the middle of a
// day is its number and a half. The grain is the smallest step: a day, or less on a short tape.
// One object, one clock, no library: a drag, a throw, a wind to a place and playback all change the
// same position, and any of them can interrupt the others.

type Mode = "still" | "held" | "glide" | "wind" | "play";

/** How fast the tape settles after it was let go, per second. */
const pull = 6.5;
/** Seconds of its own speed the tape still runs when it is let go. */
const carry = 0.34;
/** Days per second while playing, and seconds of rest at each good part. */
const pace = 26;
const rest = 2.7;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const ease = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export class Winder {
  position: number;
  mode: Mode = "still";
  length: number;
  stops: readonly number[];
  grain: number;
  /**
   * What the rest of the page talks about: the place the tape is running to, or the last good part
   * that came by under the hand, or whatever is under the playhead when it stands.
   */
  focus: number;
  /** For people who asked for less motion: the tape jumps instead of running. */
  calm = false;
  private speed = 0;
  private target = 0;
  private from = 0;
  private time = 0;
  private duration = 1;
  private waiting = 0;
  private frame = 0;
  private last = 0;
  private readonly watchers = new Set<(position: number) => void>();
  private readonly listeners = new Set<() => void>();

  constructor(length: number, stops: readonly number[], position: number, grain = 1) {
    this.length = length;
    this.stops = stops;
    this.grain = grain;
    this.position = this.within(position);
    this.focus = this.position;
  }

  private within(value: number): number {
    const edge = this.grain / 2;
    return clamp(value, edge, Math.max(edge, this.length - edge));
  }

  /** Called with every new position. Returns a function that ends it. */
  watch(fn: (position: number) => void): () => void {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  }

  /** Called when the tape starts or stops doing something. */
  listen = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private become(mode: Mode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    for (const fn of this.listeners) fn();
  }

  private show(): void {
    if (this.mode === "still") this.focus = this.position;
    else if (this.mode === "wind" || this.mode === "glide") this.focus = this.target;
    else this.focus = this.near(this.position, 1.2) ?? this.focus;
    for (const fn of this.watchers) fn(this.position);
  }

  /** Another tape is put in. */
  load(length: number, stops: readonly number[], position?: number, grain = 1): void {
    this.length = length;
    this.stops = stops;
    this.grain = grain;
    if (position !== undefined) {
      this.become("still");
      this.position = position;
    }
    this.position = this.within(this.position);
    this.show();
  }

  /** The good part that is at most so many steps away. */
  near(position: number, reach: number, stops = this.stops): number | undefined {
    let best: number | undefined;
    for (const stop of stops) if (Math.abs(stop - position) <= reach * this.grain && (best === undefined || Math.abs(stop - position) < Math.abs(best - position))) best = stop;
    return best;
  }

  /** Where the tape would come to rest: at a good part if there is one close by, else in the middle of a step. */
  settling(position: number, reach = 4): number {
    return this.near(position, reach) ?? this.within((Math.floor(clamp(position, 0, this.length) / this.grain) + 0.5) * this.grain);
  }

  hold(): void {
    this.speed = 0;
    this.become("held");
  }

  /** Moves the tape under the hand. */
  drag(position: number): void {
    this.position = this.within(position);
    this.show();
  }

  /** Lets go with this speed, in days per second. */
  release(speed: number): void {
    const end = this.within(this.position + speed * carry);
    // The harder the throw, the farther a good part reaches out for the tape, but never against the throw.
    const ahead = this.stops.filter((stop) => (stop - this.position) * speed > 0);
    this.target = this.near(end, (Math.abs(speed) * 0.05) / this.grain, ahead) ?? this.settling(end);
    if (this.calm) {
      this.jump(this.target);
      return;
    }
    this.speed = speed;
    this.become("glide");
    this.show();
    this.run();
  }

  jump(position: number): void {
    this.position = this.within(position);
    this.become("still");
    this.show();
  }

  wind(position: number, duration?: number): void {
    this.target = this.within(position);
    const way = Math.abs(this.target - this.position) / this.grain;
    if (this.calm || way < 0.01) {
      this.jump(this.target);
      return;
    }
    this.from = this.position;
    this.time = 0;
    this.duration = duration ?? clamp(0.3 + Math.sqrt(way) * 0.055, 0.35, 1.3);
    this.become("wind");
    // Whoever asks before the first step hears already where it goes.
    this.show();
    this.run();
  }

  /** The next good part in this direction, seen from here or from another place. */
  beside(direction: 1 | -1, from?: number): number | undefined {
    const here = from ?? (this.mode === "wind" || this.mode === "glide" ? this.target : this.position);
    const aside = 0.3 * this.grain;
    const list = this.stops.filter((stop) => (direction > 0 ? stop > here + aside : stop < here - aside));
    return direction > 0 ? list[0] : list[list.length - 1];
  }

  play(): void {
    // At the end of the tape it starts again from the beginning.
    if (this.position > this.length - this.grain) this.position = this.grain / 2;
    this.waiting = this.near(this.position, 0.3) === undefined ? 0 : rest * 0.35;
    this.become("play");
    this.run();
  }

  stop(): void {
    if (this.mode === "play") this.wind(this.settling(this.position, 2));
  }

  get playing(): boolean {
    return this.mode === "play";
  }

  /** Moves everything on by so many seconds. False when there is nothing left to move. */
  step(seconds: number): boolean {
    if (this.mode === "glide") {
      // A spring that comes to rest without swinging back, at whatever speed it was let go.
      const away = this.position - this.target;
      const push = this.speed + pull * away;
      const fade = Math.exp(-pull * seconds);
      this.position = this.target + (away + push * seconds) * fade;
      this.speed = (this.speed - pull * push * seconds) * fade;
      if (Math.abs(this.position - this.target) < 0.004 * this.grain && Math.abs(this.speed) < 0.08 * this.grain) {
        this.position = this.target;
        this.become("still");
      }
      this.position = this.within(this.position);
    } else if (this.mode === "wind") {
      this.time += seconds;
      const done = Math.min(1, this.time / this.duration);
      this.position = this.from + (this.target - this.from) * ease(done);
      if (done === 1) this.become("still");
    } else if (this.mode === "play") {
      if (this.waiting > 0) this.waiting -= seconds;
      else {
        const way = pace * Math.max(this.grain, this.length / 365) * seconds;
        const next = this.stops.find((stop) => stop > this.position + 0.001 * this.grain);
        if (this.calm && next !== undefined) {
          this.position = next;
          this.waiting = rest;
        } else if (next !== undefined && next <= this.position + way) {
          this.position = next;
          this.waiting = rest;
        } else this.position += way;
        if (next === undefined && (this.calm || this.position >= this.length - this.grain / 2)) {
          this.position = this.length - this.grain / 2;
          this.become("still");
        }
      }
    }
    return this.mode === "glide" || this.mode === "wind" || this.mode === "play";
  }

  private run(): void {
    if (this.frame) return;
    this.last = performance.now();
    const tick = (now: number) => {
      const moving = this.step(clamp((now - this.last) / 1000, 0, 0.05));
      this.last = now;
      this.show();
      this.frame = moving ? requestAnimationFrame(tick) : 0;
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Stops the clock for good. */
  end(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.mode = "still";
  }
}
