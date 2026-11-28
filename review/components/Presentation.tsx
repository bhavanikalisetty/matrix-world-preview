"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { firstTopicHref } from "../app/appendix/topics";
import { chapters } from "./Slides";

// Keep earlier evidence links useful from the earlier technical review.
const earlierSlides: Record<string, string> = {
  "cold-start": "readiness",
  "setup-profile": "browser-trial",
  playback: "readiness",
  memory: "browser-trial",
  cost: "economics",
  docs: "follow-ups",
  distribution: "follow-ups",
  replay: "follow-ups",
  training: "follow-ups",
};

function Chevron({ direction }: { direction: "left" | "right" }) {
  return <span aria-hidden="true" className={"chevron " + direction} />;
}

export default function Presentation() {
  const router = useRouter();
  const [active, setActive] = useState(0);
  const [canExpand, setCanExpand] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);

  useEffect(() => {
    const update = () => {
      const hash = window.location.hash.slice(1);
      const index = chapters.findIndex(
        (item) => item.id === (earlierSlides[hash] ?? hash),
      );
      setActive(index < 0 ? 0 : index);
    };
    const syncFullscreen = () =>
      setExpanded(Boolean(document.fullscreenElement));
    update();
    setCanExpand(Boolean(document.fullscreenEnabled));
    window.addEventListener("hashchange", update);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => {
      window.removeEventListener("hashchange", update);
      document.removeEventListener("fullscreenchange", syncFullscreen);
    };
  }, []);

  const go = useCallback(
    (index: number) => {
      if (index === chapters.length) {
        router.push(firstTopicHref);
        return;
      }
      const target = chapters[index];
      if (!target) return;
      window.location.hash = target.id;
      setActive(index);
      stage.current?.scrollTo({ top: 0, behavior: "instant" });
    },
    [router],
  );

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled)
        await document.documentElement.requestFullscreen();
    } catch {
      // The browser can disallow fullscreen when another app or a parent frame owns it.
    }
  }, []);

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        menu.current?.open
      )
        return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.closest("input, textarea, select, [contenteditable=true]"))
          return;
        if (event.key === " " && target.closest("a, button")) return;
      }
      if (["ArrowRight", "PageDown", " "].includes(event.key)) {
        event.preventDefault();
        go(active + 1);
      } else if (["ArrowLeft", "PageUp"].includes(event.key)) {
        event.preventDefault();
        go(active - 1);
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        go(event.key === "Home" ? 0 : chapters.length - 1);
      } else if (event.key.toLowerCase() === "f") {
        void toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [active, go, toggleFullscreen]);

  const openMenu = () => {
    menu.current?.showModal();
    setMenuOpen(true);
  };
  const closeMenu = () => {
    menu.current?.close();
  };
  return (
    <div className="presentation">
      <header className="app-header">
        <div className="masthead">
          <img src="/assets/fal.svg" width="49" height="20" alt="fal" />
          {active > 0 && <span className="product-name">Serverless × WMA</span>}
        </div>
        <div className="header-controls">
          <button
            className="menu-control"
            onClick={openMenu}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
          >
            <span className="menu-icon" aria-hidden="true" />
            Contents
          </button>
          {canExpand && (
            <button
              className="expand"
              onClick={() => void toggleFullscreen()}
              aria-label={expanded ? "Exit full screen" : "Enter full screen"}
              title={expanded ? "Exit full screen (F)" : "Full screen (F)"}
            >
              <span aria-hidden="true" className="expand-icon" />
            </button>
          )}
        </div>
      </header>
      <main className="stage" ref={stage} id="slides" aria-label="Presentation">
        {chapters.map(({ Slide }, index) => (
          <section
            key={chapters[index].id}
            className={
              "slide slide-" +
              chapters[index].id +
              (active === index ? " current" : "")
            }
            hidden={active !== index}
            aria-label={chapters[index].title}
          >
            <Slide />
          </section>
        ))}
      </main>
      <footer className="app-footer">
        <div className="position">
          {active === 0 && <span className="byline">Bhavani Kalisetty</span>}
          <span className="counter">
            {String(active + 1).padStart(2, "0")} <i>/</i>{" "}
            {String(chapters.length).padStart(2, "0")}
          </span>
        </div>
        <div className="pager">
          <button
            disabled={active === 0}
            onClick={() => go(active - 1)}
            aria-label="Previous slide"
          >
            <Chevron direction="left" />
          </button>
          <button
            onClick={() => go(active + 1)}
            className={
              active === chapters.length - 1 ? "next-topic" : undefined
            }
            aria-label={
              active === chapters.length - 1
                ? "Next appendix topic"
                : "Next slide"
            }
          >
            {active === chapters.length - 1 ? (
              "Next"
            ) : (
              <Chevron direction="right" />
            )}
          </button>
        </div>
        <div
          className="progress-line"
          style={{ width: ((active + 1) / chapters.length) * 100 + "%" }}
        />
      </footer>
      <span role="status" aria-live="polite" className="sr-only">
        Slide {active + 1} of {chapters.length}. {chapters[active].title}.
      </span>
      <dialog
        ref={menu}
        onClose={() => setMenuOpen(false)}
        onClick={(e) => {
          if (e.target === menu.current) closeMenu();
        }}
        aria-labelledby="contents-title"
      >
        <div className="contents-inner">
          <div className="contents-head">
            <h2 id="contents-title">Contents</h2>
            <button type="button" onClick={closeMenu}>
              Close
            </button>
          </div>
          <nav aria-label="Slides">
            {chapters.map((chapter, i) => (
              <a
                key={chapter.id}
                aria-current={active === i ? "page" : undefined}
                href={"#" + chapter.id}
                onClick={(event) => {
                  event.preventDefault();
                  go(i);
                  closeMenu();
                }}
              >
                <span>{String(i + 1).padStart(2, "0")}</span>
                {chapter.title}
              </a>
            ))}
          </nav>
          <div className="support-links">
            <a href="/appendix/implementation/">Implementation backlog</a>
            <a href="/appendix/evidence/">Sources</a>
          </div>
        </div>
      </dialog>
    </div>
  );
}
