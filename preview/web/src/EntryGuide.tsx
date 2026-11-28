import { useEffect, useLayoutEffect, useRef, useState } from "react";

const tips = [
  {
    title: "Walk through the scene",
    body: (
      <>
        Hold <kbd>W</kbd> or <kbd>S</kbd> to walk forward or back. Use{" "}
        <kbd>A</kbd> and <kbd>D</kbd> to step sideways. On touchscreens, hold
        the on-screen keys.
      </>
    ),
  },
  {
    title: "Turn the camera",
    body: (
      <>
        Hold <kbd>←</kbd> or <kbd>→</kbd> to turn. Enable{" "}
        <b>Look up and down</b> during play to use <kbd>↑</kbd> and <kbd>↓</kbd>
        .
      </>
    ),
  },
  {
    title: "Save a postcard",
    body: (
      <>
        Use the camera button during play to save the frame you see. Use the
        fullscreen button for a larger view.
      </>
    ),
  },
  {
    title: "Return to the starting image",
    body: (
      <>
        Choose <b>Restart world</b> to explore the same image again. To try
        another image, leave the world first.
      </>
    ),
  },
];

export function EntryGuide() {
  const [page, setPage] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [paused, setPaused] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [hovered, setHovered] = useState(false);
  const region = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      if (query.matches) setPaused(true);
    };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    if (hidden || paused || hovered) return;
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      if (!document.hidden)
        timer = window.setTimeout(
          () => setPage((p) => (p + 1) % tips.length),
          8000,
        );
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [hidden, paused, hovered, page]);

  useLayoutEffect(() => {
    const guide = region.current;
    return () => {
      if (guide?.contains(document.activeElement))
        guide.closest<HTMLElement>(".stage")?.focus({ preventScroll: true });
    };
  }, []);

  function turnPage(delta: number) {
    setPaused(true);
    setPage((p) => (p + delta + tips.length) % tips.length);
  }

  return (
    <section
      ref={region}
      className={"entry-guide" + (hidden ? " collapsed" : "")}
      aria-label="Player guide"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !hidden) {
          setHidden(true);
          toggle.current?.focus();
        }
      }}
    >
      <div className="guide-top">
        {!hidden && (
          <span>
            Player guide{" "}
            <span className="guide-count">
              {page + 1} / {tips.length}
            </span>
          </span>
        )}
        <button
          ref={toggle}
          type="button"
          aria-expanded={!hidden}
          aria-controls="guide-content"
          onClick={() => setHidden(!hidden)}
          onFocus={() => setPaused(true)}
        >
          {hidden ? "Show guide" : "Hide guide"}
        </button>
      </div>
      <div id="guide-content" hidden={hidden}>
        <div aria-live={paused ? "polite" : "off"} aria-atomic="true">
          <h3>{tips[page].title}</h3>
          <p>{tips[page].body}</p>
        </div>
        <div className="guide-nav">
          <button
            type="button"
            aria-label="Previous tip"
            onFocus={() => setPaused(true)}
            onClick={() => turnPage(-1)}
          >
            Previous
          </button>
          <button
            type="button"
            aria-label="Next tip"
            onFocus={() => setPaused(true)}
            onClick={() => turnPage(1)}
          >
            Next
          </button>
          <button
            type="button"
            className="guide-auto"
            onClick={() => setPaused(!paused)}
          >
            {paused ? "Resume tips" : "Pause tips"}
          </button>
        </div>
      </div>
    </section>
  );
}
