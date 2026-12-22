/** One of the little tabs on the back of a cassette: in its place, or broken out. */
export function Switch({ on, change, children }: { on: boolean; change: (on: boolean) => void; children: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => change(!on)}>
      <span className="switch-slot" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}
