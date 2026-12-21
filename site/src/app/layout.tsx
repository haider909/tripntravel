import type { Metadata, Viewport } from "next";
import {
  Atkinson_Hyperlegible_Next,
  Bricolage_Grotesque,
} from "next/font/google";
import "./globals.css";
import "./marquee.css";
import { BackToTop } from "@/components/BackToTop";
import { CookieNotice } from "@/components/CookieNotice";
import { DragAutoScroll } from "@/components/DragAutoScroll";
import { SiteChrome } from "@/components/SiteChrome";
import { DEFAULT_PHONE, IS_LOCAL_MODE, rememberPhone, SITE } from "@/lib/site";

// Served from our own site, so the text appears without waiting on Google.
const headFont = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-head",
});
// Next.js has no size data for this font, so it cannot make a matched fallback. Verdana (set in globals.css) has
// similar letter sizes. The fallback is kept out of --font-body on purpose: in Urdu that variable comes first, and
// a system font there would show Urdu letters before the Nastaliq font gets a chance.
const bodyFont = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-body",
  adjustFontFallback: false,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F5D000",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  icons: {
    // Sharp at every size: browsers pick the one that fits the screen, Google prefers multiples of 48.
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      ...[32, 48, 96, 144, 192, 512].map((n) => ({ url: `/img/tt-icon-${n}.png?v=2`, sizes: `${n}x${n}`, type: "image/png" })),
    ],
    apple: [{ url: "/img/tt-apple-touch-icon.png?v=2" }],
  },
};

// Every page refreshes within a minute, so a changed phone number shows everywhere (own-server mode has no
// cached web request to do this by itself).
export const revalidate = 60;

async function savedPhone(): Promise<string> {
  if (IS_LOCAL_MODE) {
    try {
      const { getLocalDb } = await import("@/lib/local-db");
      const row = getLocalDb().prepare("SELECT phone FROM business_settings WHERE id = 1").get() as { phone: string } | undefined;
      return row?.phone || DEFAULT_PHONE;
    } catch {
      return DEFAULT_PHONE;
    }
  }
  try {
    const res = await fetch(
      `${SITE.supabaseUrl}/rest/v1/business_settings?select=phone`,
      {
        headers: { apikey: SITE.supabaseKey },
        next: { revalidate: 60 },
      },
    );
    const rows = res.ok ? ((await res.json()) as Array<{ phone: string }>) : [];
    return rows[0]?.phone || DEFAULT_PHONE;
  } catch {
    return DEFAULT_PHONE;
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const phone = await savedPhone();
  rememberPhone(phone);

  return (
    <html
      lang="en"
      className={`${headFont.variable} ${bodyFont.variable}`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `window.ttPhone=${JSON.stringify(phone).replace(/</g, "\\u003c")}`,
          }}
        />
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('tt-theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}",
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* The four Urdu letters on the language button. Keep this a normal stylesheet: loaded late, the font changes their size and the whole page jumps. */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@500&text=%D8%A7%D8%B1%D8%AF%D9%88&display=swap"
        />
      </head>
      <body>
        <SiteChrome>{children}</SiteChrome>
        <BackToTop />
        <DragAutoScroll />
        <CookieNotice />
      </body>
    </html>
  );
}
