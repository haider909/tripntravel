"use client";

import { useEffect } from "react";

const EDGE = 110; // how close to the top or bottom of the window (in pixels) the scrolling starts
const FASTEST = 26; // pixels per frame at the very edge

/**
 * While a picture or file is being dragged, moving the cursor near the top or bottom of the window scrolls the page.
 * Browsers scroll very slowly, or not at all, in that situation, which makes long pages hard to drop onto.
 */
export function DragAutoScroll() {
  useEffect(() => {
    let y = 0;
    let frame = 0;

    const step = () => {
      const h = window.innerHeight;
      const speed =
        y < EDGE
          ? -FASTEST * (1 - y / EDGE)
          : y > h - EDGE
            ? FASTEST * (1 - (h - y) / EDGE)
            : 0;
      if (speed) window.scrollBy({ top: speed, behavior: "instant" });
      frame = requestAnimationFrame(step);
    };
    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };
    const onDragOver = (e: DragEvent) => {
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(step);
    };
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget) stop();
    };

    document.addEventListener("dragover", onDragOver);
    document.addEventListener("dragleave", onLeave);
    document.addEventListener("dragend", stop);
    document.addEventListener("drop", stop);
    return () => {
      stop();
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("dragleave", onLeave);
      document.removeEventListener("dragend", stop);
      document.removeEventListener("drop", stop);
    };
  }, []);

  return null;
}
