"use client";

import React, { useEffect, useRef, useState } from "react";
import { uploadPackagePicture } from "@/lib/files";
import { sameOffer, type OfferKey } from "@/lib/duplicate-offer";
import { formatPKR } from "@/lib/site";
import type { PosterReading } from "@/lib/poster-reader.server";
import { refreshSite } from "./refreshSite";
import type { PortalTools } from "./types";

const MAX_FILES = 10;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface Picked {
  file: File;
  url: string;
}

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
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("That picture could not be prepared.");
  // JPEG has no see-through areas; without this they turn black and the words cannot be read.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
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
  // Each chosen picture keeps a small preview address, so staff can see what they picked and take one out.
  const [picked, setPicked] = useState<Picked[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDetailsElement>(null);

  // A picture that is already in the list (same name and size) is not added a second time.
  const addFiles = (files: File[]) =>
    setPicked((all) => {
      const seen = new Set(all.map((p) => `${p.file.name}|${p.file.size}`));
      const fresh = files.filter((f) => {
        const key = `${f.name}|${f.size}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return [
        ...all,
        ...fresh.map((file) => ({ file, url: URL.createObjectURL(file) })),
      ];
    });
  const dropAll = () => {
    picked.forEach((p) => URL.revokeObjectURL(p.url));
    setPicked([]);
    if (fileRef.current) fileRef.current.value = "";
  };
  const dropOne = (i: number) => {
    URL.revokeObjectURL(picked[i].url);
    setPicked((all) => all.filter((_, n) => n !== i));
  };

  // Ctrl+V adds a copied picture while this section is open. Pasting into a text box is left alone.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (busy || !panelRef.current?.open || !e.clipboardData) return;
      if ((e.target as Element | null)?.closest?.("input, textarea, [contenteditable]")) return;
      const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      // Copied pictures all arrive as "image.png", so each is named after what is in it: pasting the same one twice adds it once.
      void Promise.all(
        files.map(async (f) => {
          const hash = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
          const id = Array.from(new Uint8Array(hash).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
          return new File([f], `pasted-${id}.${f.type.split("/")[1]}`, { type: f.type });
        }),
      ).then(addFiles);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [busy]);


  const setLine = (i: number, line: Partial<Line>) =>
    setLines((all) => all.map((l, n) => (n === i ? { ...l, ...line } : l)));

  const readOne = async (file: File, i: number, known: OfferKey[]) => {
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
      throw new Error(data?.error || "Could not read this picture.");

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
    const offer: OfferKey = {
      title: r.title,
      price: r.price,
      departures: r.departures ?? [],
    };
    if (known.some((k) => sameOffer(k, offer))) {
      return setLine(i, {
        state: "skipped",
        text: `Skipped: "${r.title}" is already in your list (same offer, not added twice).`,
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
    known.push(offer);
    await tools.log(`package drafted from poster: ${r.title}`);
    setLine(i, {
      state: "done",
      saved: { id: created.id, title: r.title, shown: false },
      text: `Saved hidden: ${r.title}, ${formatPKR(r.price)}.${r.notes ? ` Check: ${r.notes}` : ""}`,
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
    const files = picked.slice(0, MAX_FILES).map((p) => p.file);
    // Only pictures that were dealt with leave the list. A failed one, or one past the limit, stays for another go.
    const finished = new Set<File>();
    if (!files.length || busy) return;
    setBusy(true);
    setLines(
      files.map((f) => ({
        name: f.name,
        state: "working",
        text: "Waiting for its turn…",
      })),
    );
    void tools
      .run(async () => {
        const known = (
          await tools.db<
            Array<{ title: string; price: number; departures: string[] | null }>
          >("products?select=title,price,departures")
        ).map((k) => ({
          title: k.title,
          price: Number(k.price),
          departures: k.departures ?? [],
        }));
        for (let i = 0; i < files.length; i++) {
          try {
            setLine(i, { text: "Reading…" });
            await readOne(files[i], i, known);
            finished.add(files[i]);
          } catch (err) {
            const text =
              err instanceof Error
                ? err.message
                : "Could not read this picture.";
            setLine(i, { state: "error", text });
            if (text.startsWith("The poster reader is not switched on")) {
              // None of the others can be read either, so they must not stay "waiting".
              for (let n = i + 1; n < files.length; n++)
                setLine(n, { state: "skipped", text: "Not read." });
              return;
            }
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
        picked.forEach((p) => finished.has(p.file) && URL.revokeObjectURL(p.url));
        setPicked((all) => all.filter((p) => !finished.has(p.file)));
      });
  };

  return (
    <details ref={panelRef} className="box coupon-panel">
      <summary>Add packages from posters (automatic)</summary>
      <form className="poster-add" onSubmit={start}>
        <label className="poster-drop">
          <span className="poster-drop-icon" aria-hidden="true">
            ⬆
          </span>
          <b>Choose poster pictures<span className="desk-only">, drop them here, or press Ctrl + V</span></b>
          <small><span className="desk-only">Copied a picture from Facebook? Just press Ctrl + V. </span>JPG, PNG or WebP, up to {MAX_FILES} at a time.</small>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={busy}
            onChange={(e) => {
              addFiles(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </label>
        {picked.length ? (
          <div className="poster-picked">
            <ul className="poster-thumbs">
              {picked.slice(0, MAX_FILES).map((p, i) => (
                <li key={p.url}>
                  <img src={p.url} alt={p.file.name} />
                  <button
                    type="button"
                    aria-label={`Remove ${p.file.name}`}
                    disabled={busy}
                    onClick={() => dropOne(i)}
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
                className="textlink mini"
                disabled={busy}
                onClick={dropAll}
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
          className="textlink mini poster-clear"
          onClick={() => setLines([])}
        >
          Clear these results
        </button>
      ) : null}
    </details>
  );
}
