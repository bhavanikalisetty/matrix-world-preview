"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { topicOrder, topics } from "../app/appendix/topics";

export default function AppendixPager({ topic }: { topic: string }) {
  const index = topicOrder.indexOf(topic);
  const previous = topicOrder[index - 1];
  const next = topicOrder[index + 1];
  const previousHref = previous ? `/appendix/${previous}/` : "/#appendix";
  const nextHref = next ? `/appendix/${next}/` : "/#appendix";
  const router = useRouter();
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.shiftKey
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          "input, textarea, select, [contenteditable=true], [role=slider]",
        )
      )
        return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      router.push(event.key === "ArrowLeft" ? previousHref : nextHref);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previousHref, nextHref, router]);
  return (
    <nav className="reading-pager" aria-label="Appendix topics">
      <Link
        href={previousHref}
        rel="prev"
        title={previous ? topics[previous].title : "Appendix index"}
      >
        Previous
      </Link>
      <span>
        Appendix {index + 1} / {topicOrder.length}
      </span>
      <Link
        href={nextHref}
        rel={next ? "next" : undefined}
        title={next ? topics[next].title : "Appendix index"}
      >
        {next ? "Next" : "Back to index"}
      </Link>
    </nav>
  );
}
