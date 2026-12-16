import type { Metadata, Viewport } from "next";
import {
  Atkinson_Hyperlegible_Next,
  Bricolage_Grotesque,
} from "next/font/google";
import "./globals.css";
import "./marquee.css";
import { BackToTop } from "@/components/BackToTop";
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
    icon: [{ url: "/img/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/img/apple-touch-icon.png" }],
  },
};

async function savedPhone(): Promise<string> {
  if (IS_LOCAL_MODE) return DEFAULT_PHONE;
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
        {/* The four Urdu letters on the language button. Added by script so this stylesheet does not hold up the first paint. */}
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html:
              "(function(){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@500&text=%D8%A7%D8%B1%D8%AF%D9%88&display=swap';document.head.appendChild(l)})()",
          }}
        />
      </head>
      <body>
        <SiteChrome>{children}</SiteChrome>
        <BackToTop />
        <DragAutoScroll />
      </body>
    </html>
  );
}
