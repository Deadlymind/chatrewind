import { describe, expect, test } from "vitest";
import { Winder } from "./winder";

/** Runs the clock of a tape by hand until it stands. */
function run(winder: Winder, most = 60): number {
  let seconds = 0;
  while (winder.step(1 / 60) && seconds < most) seconds += 1 / 60;
  return seconds;
}
// The tests have no screen to draw on: the clock is moved by hand.
globalThis.requestAnimationFrame ??= () => 1;
globalThis.cancelAnimationFrame ??= () => undefined;
const tape = (position = 0.5) => new Winder(365, [40.5, 100.5, 103.5, 300.5], position);

describe("the tape", () => {
  test("winds to a place and stands there", () => {
    const winder = tape();
    winder.wind(300.5);
    expect(run(winder)).toBeLessThan(1.4);
    expect([winder.position, winder.mode]).toEqual([300.5, "still"]);
  });

  test("comes to rest at a good part near by, or in the middle of a day", () => {
    const winder = tape();
    expect([winder.settling(42.9), winder.settling(60.2), winder.settling(-5), winder.settling(900)]).toEqual([40.5, 60.5, 0.5, 364.5]);
  });

  test("runs on after a throw, slows down and stops at a good part", () => {
    const winder = tape(80.5);
    winder.hold();
    winder.drag(85);
    winder.release(60);
    const seconds = run(winder);
    expect([winder.position, winder.mode]).toEqual([103.5, "still"]);
    expect(seconds).toBeLessThan(3);
  });

  test("never leaves its ends, and never comes back from a hard throw", () => {
    const winder = tape(320);
    winder.release(4000);
    run(winder);
    expect(winder.position).toBe(364.5);
    winder.drag(-20);
    expect(winder.position).toBe(0.5);
  });

  test("goes from one good part to the next, counted from the place it is running to", () => {
    const winder = tape();
    winder.wind(winder.beside(1) ?? 0);
    winder.wind(winder.beside(1) ?? 0);
    run(winder);
    expect(winder.position).toBe(100.5);
    expect([winder.beside(-1), winder.beside(1)]).toEqual([40.5, 103.5]);
  });

  test("plays from good part to good part and rests at each", () => {
    const winder = tape(39);
    winder.play();
    winder.step(0.05);
    winder.step(0.05);
    expect(winder.position).toBe(40.5);
    for (let time = 0; time < 2; time += 0.05) winder.step(0.05);
    expect(winder.position).toBe(40.5);
    run(winder);
    expect([winder.position, winder.mode]).toEqual([364.5, "still"]);
  });

  test("jumps for people who asked for less motion", () => {
    const winder = tape();
    winder.calm = true;
    winder.wind(200.5);
    expect([winder.position, winder.mode]).toEqual([200.5, "still"]);
  });

  test("tells where it is going while it runs, and what it passed while it is held", () => {
    const winder = tape();
    winder.wind(300.5);
    // At once: other figures may come in before the first step, and the page asks what is on show then.
    expect([winder.focus, winder.position]).toEqual([300.5, 0.5]);
    winder.step(0.01);
    winder.drag(150);
    expect(winder.focus).toBe(300.5);
    winder.hold();
    winder.drag(103);
    expect(winder.focus).toBe(103.5);
    winder.drag(150);
    expect(winder.focus).toBe(103.5);
  });

  test("a tape of one evening moves in steps of ten minutes", () => {
    const grain = 1 / 144;
    const winder = new Winder(1, [0.5 + grain / 2], 0, grain);
    expect(winder.position).toBeCloseTo(grain / 2);
    expect(winder.settling(0.25)).toBeCloseTo(0.25 + grain / 2);
    expect(winder.settling(0.51)).toBeCloseTo(0.5 + grain / 2);
    winder.wind(1);
    run(winder);
    expect(winder.position).toBeCloseTo(1 - grain / 2);
  });
});
