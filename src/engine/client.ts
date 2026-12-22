"use client";
// The page's end of the worker. One reader holds one chat.
import type { Answer, Asks, Name } from "./protocol";
import { label, ReadError } from "./types";

export class Reader {
  private worker: Worker | undefined;
  private count = 0;
  private readonly waiting = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void; progress?: (done: number) => void }>();

  private start(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      const asked = this.waiting.get(data.id);
      if (!asked) return;
      if ("progress" in data) return asked.progress?.(data.progress);
      this.waiting.delete(data.id);
      if ("done" in data) asked.resolve(data.done as never);
      else asked.reject(new ReadError(data.failed.text || label("The chat could not be read. Try a smaller part of it."), data.failed.columns));
    };
    // A worker that cannot start or runs out of memory answers nobody.
    worker.onerror = () => this.end();
    this.worker = worker;
    return worker;
  }

  ask<K extends Name>(name: K, ask: Asks[K]["ask"], progress?: (done: number) => void): Promise<Asks[K]["answer"]> {
    return new Promise((resolve, reject) => {
      this.count += 1;
      this.waiting.set(this.count, { resolve: resolve as (value: never) => void, reject, progress });
      try {
        this.start().postMessage({ id: this.count, name, ask });
      } catch {
        this.waiting.delete(this.count);
        reject(new ReadError(label("The chat could not be read. Try a smaller part of it.")));
      }
    });
  }

  /** Stops at once, whatever is being done, and tells whoever still waits for an answer. */
  end(): void {
    this.worker?.terminate();
    this.worker = undefined;
    const waiting = [...this.waiting.values()];
    this.waiting.clear();
    for (const { reject } of waiting) reject(new ReadError(label("The chat could not be read. Try a smaller part of it.")));
  }
}
