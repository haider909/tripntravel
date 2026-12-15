"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { uploadPackagePicture } from "@/lib/files";
import { formatPKR } from "@/lib/site";
import type { PosterReading } from "@/lib/poster-reader.server";
import { refreshSite } from "./refreshSite";
import type { PortalTools } from "./types";

const MAX_FILES = 10;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface Line {
  name: string;
  state: "working" | "done" | "skipped" | "error";
  text: string;
  /** Set once the package is saved, so staff can show or hide it from here. */
  saved?: { id: string; title: string; shown: boolean };
}

// A smaller copy for the reader, so each picture uploads quickly.
async function pictureForReader(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("That picture could not be opened.");
  });
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), {
    width: Math.round(image.width * scale),
    height: Math.round(image.height * scale),
  });
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

/**
 * Staff choose poster pictures. Each one is read, and a package that looks right is saved as a HIDDEN draft
 * for staff to check and then show. Nothing reaches customers without a person looking at it first.
 */
export function PosterAgentPanel({ tools }: { tools: PortalTools }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Small previews of the chosen pictures, so staff can see what they picked and take one out.
  const previews = useMemo(
    () => picked.slice(0, MAX_FILES).map((f) => URL.createObjectURL(f)),
    [picked],
  );
  useEffect(
    () => () => previews.forEach((u) => URL.revokeObjectURL(u)),
    [previews],
  );

  // The local test database has no staff sign-in for this.
  if (process.env.NEXT_PUBLIC_APP_MODE === "local") return null;

  const setLine = (i: number, line: Partial<Line>) =>
    setLines((all) => all.map((l, n) => (n === i ? { ...l, ...line } : l)));

  const readOne = async (
    file: File,
    i: number,
    known: Array<{ title: string; price: number }>,
  ) => {
    if (!IMAGE_TYPES.includes(file.type))
      return setLine(i, {
        state: "skipped",
        text: "Skipped: use a JPG, PNG or WebP picture.",
      });
    const image = await pictureForReader(file);
    const res = await fetch("/api/read-poster/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await tools.token()}`,
      },
      body: JSON.stringify({ image, type: "image/jpeg" }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      reading?: PosterReading;
    } | null;
    if (data?.error === "not_configured") {
      throw new Error(
        "The poster reader is not switched on yet. The site owner adds a free Google key (GEMINI_API_KEY) to the .env file.",
      );
    }
    if (!res.ok || !data?.reading)
      return setLine(i, {
        state: "error",
        text: data?.error || "Could not read this picture.",
      });

    const r = data.reading;
    if (!r.isOffer)
      return setLine(i, {
        state: "skipped",
        text: "Skipped: this does not look like a package, tour or visa.",
      });
    if (!r.title || r.price === null) {
      return setLine(i, {
        state: "skipped",
        text: `Skipped: no ${r.title ? "price" : "title"} found on the poster. Add it by hand with + Add package.`,
      });
    }
    if (
      known.some(
        (k) =>
          k.title.toLowerCase() === r.title.toLowerCase() &&
          k.price === r.price,
      )
    ) {
      return setLine(i, {
        state: "skipped",
        text: `Skipped: "${r.title}" at the same price is already in your list.`,
      });
    }

    const image_url = await uploadPackagePicture(tools.token, file);
    const [created] = await tools.db<Array<{ id: string }>>("products", {
      method: "POST",
      prefer: "return=representation",
      body: {
        type: r.type,
        title: r.title,
        location: r.location,
        duration: r.duration,
        price: r.price,
        departures: r.departures,
        highlights: r.highlights,
        includes: r.includes,
        image_url,
        active: false,
        source: "poster_reader",
      },
    });
    if (!created?.id)
      throw new Error(
        "The package was saved, but its number did not come back. Find it in the list below.",
      );
    known.push({ title: r.title, price: r.price });
    await tools.log(`package drafted from poster: ${r.title}`);
    setLine(i, {
      state: "done",
      saved: { id: created.id, title: r.title, shown: false },
      text: `Saved hidden: ${r.title}, ${formatPKR(r.price)}.${r.notes ? ` Check: ${r.notes}` : ""}`,
    });
  };

  // Show or hide every package saved in this round at once.
  const setAll = (shown: boolean) => {
    if (busy) return;
    const todo = lines
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => l.saved && l.saved.shown !== shown);
    if (!todo.length) return;
    void tools.run(async () => {
      for (const { l, i } of todo) {
        const item = l.saved!;
        await tools.change(`products?id=eq.${item.id}`, "PATCH", {
          active: shown,
        });
        await tools.log(`package ${shown ? "shown" : "hidden"}: ${item.title}`);
        setLine(i, { saved: { ...item, shown } });
      }
      await refreshSite(tools);
      await tools.redraw();
      tools.saved(
        shown
          ? "Those packages are now showing to customers."
          : "Those packages are now hidden.",
      );
    });
  };

  const toggle = (i: number) => {
    const item = lines[i]?.saved;
    if (!item || busy) return;
    const shown = !item.shown;
    void tools.run(async () => {
      await tools.change(`products?id=eq.${item.id}`, "PATCH", {
        active: shown,
      });
      await tools.log(`package ${shown ? "shown" : "hidden"}: ${item.title}`);
      await refreshSite(tools);
      await tools.redraw();
      setLine(i, { saved: { ...item, shown } });
    });
  };

  const start = (e: React.FormEvent) => {
    e.preventDefault();
    const files = picked.slice(0, MAX_FILES);
    if (!files.length || busy) return;
    setBusy(true);
    setLines(
      files.map((f) => ({ name: f.name, state: "working", text: "Reading…" })),
    );
    void tools
      .run(async () => {
        const known = (
          await tools.db<Array<{ title: string; price: number }>>(
            "products?select=title,price",
          )
        ).map((k) => ({
          title: k.title,
          price: Number(k.price),
        }));
        for (let i = 0; i < files.length; i++) {
          try {
            await readOne(files[i], i, known);
          } catch (err) {
            setLine(i, {
              state: "error",
              text:
                err instanceof Error
                  ? err.message
                  : "Could not read this picture.",
            });
            if (
              err instanceof Error &&
              err.message.startsWith("The poster reader is not switched on")
            )
              break;
          }
        }
        await refreshSite(tools);
        await tools.redraw();
        tools.saved(
          "Finished reading. Check the hidden packages below, then press Show on each one that is right.",
        );
      })
      .finally(() => {
        setBusy(false);
        setPicked([]);
        if (fileRef.current) fileRef.current.value = "";
      });
  };

  return (
    <details className="box coupon-panel">
      <summary>Add packages from posters (automatic)</summary>
      <form className="poster-add" onSubmit={start}>
        <label className="poster-drop">
          <span className="poster-drop-icon" aria-hidden="true">
            ⬆
          </span>
          <b>Choose poster pictures, or drop them here</b>
          <small>JPG, PNG or WebP. Up to {MAX_FILES} at a time.</small>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={busy}
            onChange={(e) => setPicked(Array.from(e.target.files ?? []))}
          />
        </label>
        {picked.length ? (
          <div className="poster-picked">
            <ul className="poster-thumbs">
              {picked.slice(0, MAX_FILES).map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <img src={previews[i]} alt={f.name} />
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    disabled={busy}
                    onClick={() =>
                      setPicked((all) => all.filter((_, n) => n !== i))
                    }
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <p>
              {Math.min(picked.length, MAX_FILES)} picture
              {Math.min(picked.length, MAX_FILES) === 1 ? "" : "s"} ready.
              {picked.length > MAX_FILES
                ? ` The other ${picked.length - MAX_FILES} are left out; add them in a second round.`
                : ""}{" "}
              <button
                type="button"
                className="linklike"
                disabled={busy}
                onClick={() => setPicked([])}
              >
                Clear all
              </button>
            </p>
          </div>
        ) : null}
        <p className="note">
          Each poster is read for you. A package that looks right is saved{" "}
          <b>hidden</b>. Check the details, then press <b>Show</b> to put it on
          the website. Always check the price and dates.
        </p>
        <button
          type="submit"
          className="btn poster-go"
          disabled={busy || !picked.length}
        >
          {busy ? "Reading…" : "Read posters and add packages"}
        </button>
      </form>
      {lines.some((l) => l.saved) ? (
        <div className="poster-bulk">
          <span>
            <b>{lines.filter((l) => l.saved).length}</b> saved this round:
          </span>
          <button
            type="button"
            className="btn"
            disabled={busy || !lines.some((l) => l.saved && !l.saved.shown)}
            onClick={() => setAll(true)}
          >
            Show all on website
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={busy || !lines.some((l) => l.saved?.shown)}
            onClick={() => setAll(false)}
          >
            Hide all
          </button>
        </div>
      ) : null}
      {lines.length ? (
        <ul className="coupon-list poster-results" aria-live="polite">
          {lines.map((l, i) => (
            <li key={i} className={`poster-${l.state}`}>
              <span className="poster-mark" aria-hidden="true">
                {l.state === "done"
                  ? "✓"
                  : l.state === "working"
                    ? "…"
                    : l.state === "skipped"
                      ? "!"
                      : "✕"}
              </span>
              <span>
                <b>{l.name}</b>
                <br />
                {l.text}
              </span>
              {l.saved ? (
                <span className="poster-actions">
                  <span className={l.saved.shown ? "badge" : "badge off"}>
                    {l.saved.shown ? "Showing" : "Hidden"}
                  </span>
                  <button
                    type="button"
                    className={
                      l.saved.shown
                        ? "btn ghost poster-toggle"
                        : "btn poster-toggle"
                    }
                    disabled={busy}
                    onClick={() => toggle(i)}
                  >
                    {l.saved.shown ? "Hide from website" : "Show on website"}
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {lines.length && !busy ? (
        <button
          type="button"
          className="linklike poster-clear"
          onClick={() => setLines([])}
        >
          Clear these results
        </button>
      ) : null}
    </details>
  );
}
