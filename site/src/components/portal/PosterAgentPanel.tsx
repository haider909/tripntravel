"use client";

import React, { useRef, useState } from "react";
import { uploadPackagePicture } from "@/lib/files";
import { formatPKR } from "@/lib/site";
import type { PosterReading } from "@/lib/poster-reader.server";
import { refreshSite } from "./refreshSite";
import type { PortalTools } from "./types";

const MAX_FILES = 10;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface Known {
  title: string;
  price: number;
  departures: string[];
}

const FILLER = new Set(["package", "tour", "the", "and", "of", "with", "a"]);
const words = (title: string) =>
  new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 1 && !FILLER.has(w)),
  );

// The same offer read twice can come back with a slightly different title, so compare the words, not the exact text.
function sameOffer(a: Known, b: Known): boolean {
  const wa = words(a.title);
  const wb = words(b.title);
  const shared = [...wa].filter((w) => wb.has(w)).length;
  if (!shared || shared / Math.max(wa.size, wb.size) < 0.75) return false;
  const sameDates =
    a.departures.length > 0 &&
    a.departures.join(",") === b.departures.join(",");
  return a.price === b.price || sameDates;
}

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
  // Each chosen picture keeps a small preview address, so staff can see what they picked and take one out.
  const [picked, setPicked] = useState<Picked[]>([]);
  const [link, setLink] = useState("");
  const [fetching, setFetching] = useState(false);
  const [linkError, setLinkError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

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

  // Downloads a picture from a link (on the server, which checks the link) and adds it like a chosen file.
  const addLink = async () => {
    const address = link.trim();
    if (!address || fetching || busy) return;
    if (picked.length >= MAX_FILES) {
      setLinkError(`Up to ${MAX_FILES} pictures at a time.`);
      return;
    }
    setFetching(true);
    setLinkError("");
    try {
      const res = await fetch("/api/poster-link/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await tools.token()}`,
        },
        body: JSON.stringify({ url: address }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error || "The picture could not be downloaded.");
      }
      const blob = await res.blob();
      let name = "";
      try {
        name = decodeURIComponent(
          new URL(address).pathname.split("/").filter(Boolean).pop() ?? "",
        );
      } catch {
        name = "";
      }
      const ext = blob.type.split("/")[1] ?? "jpg";
      addFiles([
        new File([blob], name || `poster-from-link.${ext}`, {
          type: blob.type,
        }),
      ]);
      setLink("");
    } catch (err) {
      setLinkError(
        err instanceof Error
          ? err.message
          : "The picture could not be downloaded.",
      );
    } finally {
      setFetching(false);
    }
  };

  // The local test database has no staff sign-in for this.
  if (process.env.NEXT_PUBLIC_APP_MODE === "local") return null;

  const setLine = (i: number, line: Partial<Line>) =>
    setLines((all) => all.map((l, n) => (n === i ? { ...l, ...line } : l)));

  const readOne = async (file: File, i: number, known: Known[]) => {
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
    const offer: Known = {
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
        dropAll();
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
            onChange={(e) => {
              addFiles(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </label>
        <div className="poster-link">
          <label htmlFor="poster-link-input">
            Or paste a link to a picture or a public post
          </label>
          <div>
            <input
              id="poster-link-input"
              type="url"
              inputMode="url"
              placeholder="https://www.instagram.com/p/… or a picture link"
              value={link}
              disabled={busy || fetching}
              onChange={(e) => {
                setLink(e.target.value);
                setLinkError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addLink();
                }
              }}
            />
            <button
              type="button"
              className="btn ghost"
              disabled={busy || fetching || !link.trim()}
              onClick={() => void addLink()}
            >
              {fetching ? "Getting…" : "Add link"}
            </button>
          </div>
          {linkError ? (
            <p className="poster-link-error" role="alert">
              {linkError}
            </p>
          ) : (
            <small>
              Works with a picture link or a public Instagram or Facebook post.
              Private posts will not work.
            </small>
          )}
        </div>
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
                className="linklike"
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
          className="linklike poster-clear"
          onClick={() => setLines([])}
        >
          Clear these results
        </button>
      ) : null}
    </details>
  );
}
