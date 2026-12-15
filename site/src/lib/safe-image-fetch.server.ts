import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 8_000_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 15_000;

export class ImageLinkError extends Error {}

type ImageType = "image/jpeg" | "image/png" | "image/webp";

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

// An address that points inside a network (this computer, a home or office network, a cloud host's own
// services) must never be fetched on behalf of a link someone typed in.
function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]);
  // The web address parser writes an IPv4 address inside IPv6 in hex (::ffff:7f00:1), so read that form too.
  const hex = v6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return privateV4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  return (
    v6 === "::" ||
    v6 === "::1" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe8") ||
    v6.startsWith("fe9") ||
    v6.startsWith("fea") ||
    v6.startsWith("feb")
  );
}

async function checkedUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ImageLinkError("That is not a web link.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ImageLinkError("Use a link that starts with https://");
  }
  if (url.username || url.password)
    throw new ImageLinkError("That link cannot be used.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => []);
  if (!addresses.length)
    throw new ImageLinkError("That website could not be found.");
  if (addresses.some((a) => privateAddress(a.address)))
    throw new ImageLinkError("That link cannot be used.");
  return url;
}

function imageType(bytes: Uint8Array): ImageType | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "image/png";
  const tag = (from: number) =>
    String.fromCharCode(...bytes.slice(from, from + 4));
  if (tag(0) === "RIFF" && tag(8) === "WEBP") return "image/webp";
  return null;
}

// A post page (Instagram, Facebook and others) names its picture in the public preview tags that sites
// publish for link previews. Only that one address is read from the page.
function previewPicture(html: string, base: URL): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (
      !/(?:property|name)\s*=\s*["'](?:og:image(?::url|:secure_url)?|twitter:image)["']/i.test(
        tag,
      )
    )
      continue;
    const content = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!content) continue;
    try {
      return new URL(content.replace(/&amp;/g, "&"), base).toString();
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Downloads a JPG, PNG or WebP from a public web link. A link to a public post page works too: its preview
 * picture is used. Every hop is checked, and nothing else is accepted.
 */
export async function fetchPosterImage(
  raw: string,
  fromPage = false,
): Promise<{ bytes: Uint8Array; type: ImageType }> {
  let url = await checkedUrl(raw.trim());
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: "text/html,image/jpeg,image/png,image/webp",
        "User-Agent": "Mozilla/5.0 (poster link reader)",
      },
    }).catch(() => {
      throw new ImageLinkError(
        "The picture could not be downloaded from that link.",
      );
    });

    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next)
        throw new ImageLinkError(
          "The picture could not be downloaded from that link.",
        );
      url = await checkedUrl(new URL(next, url).toString());
      continue;
    }
    if (!res.ok || !res.body)
      throw new ImageLinkError(
        "The picture could not be downloaded from that link.",
      );

    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX_BYTES)
        throw new ImageLinkError("That picture is too big (over 8 MB).");
      chunks.push(chunk);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.length;
    }
    const type = imageType(bytes);
    if (type) return { bytes, type };
    const picture = fromPage
      ? null
      : previewPicture(new TextDecoder().decode(bytes.slice(0, 600_000)), url);
    if (picture) return fetchPosterImage(picture, true);
    throw new ImageLinkError(
      "No picture could be found at that link. The post may be private or need a sign-in. Save the picture and choose it instead.",
    );
  }
  throw new ImageLinkError("That link jumps around too many times.");
}
