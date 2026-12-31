import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./marquee.css";
import "./urdu-letters.css";
import { BackToTop } from "@/components/BackToTop";
import { CookieNotice } from "@/components/CookieNotice";
import { DragAutoScroll } from "@/components/DragAutoScroll";
import { SiteChrome } from "@/components/SiteChrome";
import { savedPayWays } from "@/lib/pay-ways.server";
import { DEFAULT_PHONE, IS_LOCAL_MODE, rememberPhone, SITE } from "@/lib/site";

// League Spartan everywhere: the variable file from github.com/theleagueof/league-spartan (licence beside it).
// The font's own line measurements put lettering high in
// buttons, tabs and menus, so they are replaced here (77% above the baseline, 17% below) to centre it.
const headFont = localFont({
  src: "./fonts/LeagueSpartan-Variable.woff2",
  weight: "200 900",
  variable: "--font-head",
  adjustFontFallback: false,
  fallback: ["TT Head Loading"],
  declarations: [
    { prop: "ascent-override", value: "77%" },
    { prop: "descent-override", value: "17%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});
// While the font loads, "TT Head Loading" and "TT Body Loading" (set in globals.css) show the text at the same
// size, so nothing jumps. They cover English letters only: a full system font here would show Urdu letters
// before the Nastaliq font gets a chance.
const bodyFont = localFont({
  src: "./fonts/LeagueSpartan-Variable.woff2",
  weight: "200 900",
  variable: "--font-body",
  adjustFontFallback: false,
  fallback: ["TT Body Loading"],
  declarations: [
    // Its small letters are small for the point size, so body text is drawn 12% larger. The two
    // measurements below are 77% and 17% divided by 1.12, as size-adjust scales them as well.
    { prop: "size-adjust", value: "112%" },
    { prop: "ascent-override", value: "68.75%" },
    { prop: "descent-override", value: "15.18%" },
    { prop: "line-gap-override", value: "0%" },
  ],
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
      ...[32, 48, 96, 144, 192, 512].map((n) => ({ url: `/img/tt-icon-${n}.png?v=7`, sizes: `${n}x${n}`, type: "image/png" })),
    ],
    apple: [{ url: "/img/tt-apple-touch-icon.png?v=7" }],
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
  const [phone, payWays] = await Promise.all([savedPhone(), savedPayWays()]);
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
              "try{var t=localStorage.getItem('tt-theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}",
          }}
        />
      </head>
      <body>
        <SiteChrome payWays={payWays}>{children}</SiteChrome>
        <BackToTop />
        <DragAutoScroll />
        <CookieNotice />
      </body>
    </html>
  );
}
