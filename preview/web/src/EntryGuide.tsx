import { useEffect, useLayoutEffect, useRef, useState } from "react";

const tips = [
  {
    title: "Walk through the scene",
    body: (
      <>
        <kbd>W</kbd> and <kbd>S</kbd> move forward and back. Use <kbd>A</kbd>{" "}
        and <kbd>D</kbd> to step sideways, or hold the on-screen keys.
      </>
    ),
  },
  {
    title: "Turn the camera",
    body: (
      <>
        Hold <kbd>←</kbd> or <kbd>→</kbd> to turn. For <kbd>↑</kbd> and{" "}
        <kbd>↓</kbd>, enable <b>Look up and down</b> during play.
      </>
    ),
  },
  {
    title: "Save a postcard",
    body: <>See a view you like? Tap the camera button to save that frame.</>,
  },
  {
    title: "Start from the same image",
    body: (
      <>
        Choose <b>Restart world</b> for another pass. To switch images, leave
        the world and pick a new one.
      </>
    ),
  },
];

export function EntryGuide() {
  const [page, setPage] = useState(0);
  const [hidden, setHidden] = useState(false);
  const region = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (hidden) return;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      if (!document.hidden && !reducedMotion.matches) {
        timer = window.setTimeout(
          () => setPage((current) => (current + 1) % tips.length),
          6000,
        );
      }
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    reducedMotion.addEventListener("change", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      reducedMotion.removeEventListener("change", schedule);
    };
  }, [hidden, page]);

  useLayoutEffect(() => {
    const guide = region.current;
    return () => {
      if (guide?.contains(document.activeElement))
        guide.closest<HTMLElement>(".stage")?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <section
      ref={region}
      className={"entry-guide" + (hidden ? " collapsed" : "")}
      data-tip={page}
      aria-label="Player guide"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !hidden) {
          setHidden(true);
          toggle.current?.focus();
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        className="guide-toggle"
        aria-label={hidden ? "Show tips" : "Hide tips"}
        aria-expanded={!hidden}
        aria-controls="guide-content"
        onClick={() => setHidden(!hidden)}
      >
        {hidden ? "Show tips" : <span aria-hidden="true">×</span>}
      </button>
      <div id="guide-content" hidden={hidden}>
        <h3>{tips[page].title}</h3>
        <p>{tips[page].body}</p>
        <div className="guide-dots" role="group" aria-label="Choose a tip">
          {tips.map((tip, index) => (
            <button
              type="button"
              key={tip.title}
              aria-label={tip.title}
              aria-current={page === index ? "true" : undefined}
              onClick={() => setPage(index)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
