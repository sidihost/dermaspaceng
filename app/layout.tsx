import type { Metadata, Viewport } from 'next'
import { Lexend_Deca, Poppins, Playfair_Display, Geist_Mono } from 'next/font/google'
import Script from 'next/script'
import MobileNav from '@/components/layout/mobile-nav'
import BodyWrapper from '@/components/layout/body-wrapper'
import ClientShell from '@/components/layout/client-shell'
import Preloader from '@/components/shared/preloader'
import { GeoProvider } from '@/lib/geo-context'
import { LocationBanner } from '@/components/location-banner'
import { ServiceWorkerRegister } from '@/components/pwa/service-worker-register'
import { ScrollPositionRestore } from '@/components/pwa/scroll-position-restore'
import { SlowConnectionBanner } from '@/components/pwa/slow-connection-banner'
import { NotifyProvider } from '@/components/shared/notify'
import { RootErrorBoundary } from '@/components/shared/root-error-boundary'
import { SiteBanner } from '@/components/shared/site-banner'
import { IncompleteProfileBanner } from '@/components/auth/incomplete-profile-banner'
import { UnverifiedEmailBanner } from '@/components/auth/unverified-email-banner'
import { PushSubscribePromptGate } from '@/components/shared/push-subscribe-prompt-gate'
import { PageViewTracker } from '@/components/shared/page-view-tracker'
import { CookieBanner } from '@/components/shared/cookie-banner'
import { AuthProvider } from '@/components/auth/auth-provider'
import { FingerprintClientProvider } from '@/components/providers/fingerprint-client-provider'
import { getServerInitialAuth } from '@/lib/server-auth-bootstrap'
import { Suspense } from 'react'
import { UMAMI_BEFORE_SEND, UMAMI_BEFORE_SEND_SCRIPT } from '@/lib/umami-before-send'
import './globals.css'

// Heavy, strictly-below-the-fold widgets (Ambient music, Birthday
// celebration, Derma AI mount) are lazy-loaded inside `ClientShell`
// with `next/dynamic` + `ssr: false`. That has to happen in a
// client component in Next.js 16 — calling `dynamic(..., { ssr:
// false })` from this server layout throws at compile time
// ("`ssr: false` is not allowed with `next/dynamic` in Server
// Components") and was the reason the Derma AI chat panel never
// appeared when users tapped the floating launcher.

const lexendDeca = Lexend_Deca({
  subsets: ["latin"],
  variable: '--font-lexend',
  display: 'swap',
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: '--font-playfair',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#7B2D8E',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

export const metadata: Metadata = {
  metadataBase: new URL('https://dermaspaceng.com'),
  title: {
    default: 'Dermaspace Esthetic & Wellness Centre | Spa & Skincare in Lagos',
    template: '%s | Dermaspace Lagos',
  },
  description: 'Dermaspace Esthetic & Wellness Centre in Lagos, Nigeria. Facial treatments, body massages, nail care, waxing, and advanced skincare in Victoria Island & Ikoyi. Book online or join the consultation list.',
  keywords: [
    'spa Lagos',
    'facial treatment Lagos',
    'body massage Victoria Island',
    'nail care Ikoyi',
    'waxing Lagos Nigeria',
    'acne treatment Lagos',
    'microneedling Lagos',
    'chemical peel Lagos',
    'best spa Nigeria',
    'wellness centre Lagos',
    'dermaspace',
    'esthetic spa Lagos',
    'luxury spa Nigeria',
    'skincare Lagos',
    'body scrub Lagos',
  ],
  authors: [{ name: 'Dermaspace Esthetic & Wellness Centre' }],
  creator: 'Dermaspace',
  publisher: 'Dermaspace Esthetic & Wellness Centre',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: 'website',
    locale: 'en_NG',
    url: 'https://dermaspaceng.com',
    siteName: 'Dermaspace Esthetic & Wellness Centre',
    title: 'Dermaspace Esthetic & Wellness Centre | Spa & Skincare in Lagos',
    description: 'Dermaspace — facial treatments, body massages, nail care, and advanced skincare in Victoria Island & Ikoyi, Lagos.',
    images: [
      {
        url: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/415302924_1075146177064225_6577577843482783337_n.png-e95maF9TCmUwX5S85lZBjxTzCvbVuH.webp',
        width: 1200,
        height: 630,
        alt: 'Dermaspace Esthetic & Wellness Centre — Spa & Skincare in Lagos',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dermaspace Esthetic & Wellness Centre | Spa & Skincare in Lagos',
    description: 'Dermaspace Lagos — facial treatments, body massages, nail care, and advanced skincare.',
    site: '@DermaspaceN',
    creator: '@DermaspaceN',
    images: ['https://hebbkx1anhila5yf.public.blob.vercel-storage.com/415302924_1075146177064225_6577577843482783337_n.png-e95maF9TCmUwX5S85lZBjxTzCvbVuH.webp'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/favicon.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  alternates: {
    canonical: 'https://dermaspaceng.com',
  },
  category: 'Spa & Wellness',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const initialAuth = await getServerInitialAuth()

  return (
    <html lang="en" className={`${lexendDeca.variable} ${poppins.variable} ${playfair.variable} ${geistMono.variable}`}>
      <head>
        {/* ─────────────────────────────────────────────────────────────
            Inline pre-React error reporter.

            Synchronous, dependency-free, runs as the FIRST script on
            the page. Catches `window.onerror` and `unhandledrejection`
            before any framework code has loaded, then forwards the
            report to /api/client-errors via `navigator.sendBeacon`.

            Why inline + synchronous?
              - If the bundle itself fails to parse, no React-based
                handler will ever run — only an inline <script> in
                <head> can capture it.
              - `sendBeacon` survives page navigation/unload so we
                still get the report when the browser bails.
              - No imports = no risk of THIS handler being the broken
                thing that hides the real broken thing.

            Output is visible in:
              Vercel → Project → Deployments → (latest) → Logs
              (filter: "[CLIENT-ERROR]")
            ──────────────────────────────────────────────────────── */}
        <script
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: `
(function(){
  try {
    var ENDPOINT = "/api/client-errors";
    var sent = 0, MAX = 5; // cap so a tight error loop can't DOS our logs
    function send(payload){
      if (sent >= MAX) return;
      sent++;
      try {
        payload.url = location.href;
        var blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
        if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, blob)) return;
        // Fallback: keepalive fetch (Safari < 14 etc.)
        if (window.fetch) {
          fetch(ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            keepalive: true
          }).catch(function(){});
        }
      } catch(_) {}
    }
    // ChunkLoadError self-heal.
    // -------------------------------------------------------------
    // When we deploy, Next.js generates new chunk hashes
    // (\`/_next/static/chunks/<hash>.js\`). A user whose tab is
    // already on the OLD HTML still has the OLD chunk URLs cached
    // in their JS bundle map. The first interaction that lazy-loads
    // a new chunk (router prefetch, dynamic import, route
    // transition) fails with "ChunkLoadError: Failed to load chunk
    // ..." and the affected feature dies — the user reported this
    // exact error after our last deploy on /services.
    //
    // The robust fix is a single hard reload, which pulls a fresh
    // HTML document with the up-to-date chunk map. We guard the
    // reload with a sessionStorage flag so a genuinely-broken chunk
    // (i.e. the new build IS missing the file) can't trap the user
    // in an infinite reload loop. After 30s the flag clears so a
    // subsequent legitimate ChunkLoadError can still trigger one
    // recovery on a future visit.
    var CHUNK_FLAG = "ds.chunkReload";
    function isChunkError(message, stack){
      var m = (message || "") + " " + (stack || "");
      return /ChunkLoadError|Loading chunk \\d+ failed|Failed to (?:load|fetch) (?:dynamically imported module|chunk)/i.test(m);
    }
    function tryChunkReload(message, stack){
      if (!isChunkError(message, stack)) return false;
      try {
        var ts = parseInt(sessionStorage.getItem(CHUNK_FLAG) || "0", 10);
        if (ts && Date.now() - ts < 30000) {
          // Already reloaded once in the last 30s — the new build
          // really is broken. Bail out so the React error boundary
          // can render a recoverable UI instead of looping.
          return false;
        }
        sessionStorage.setItem(CHUNK_FLAG, String(Date.now()));
      } catch(_) { /* sessionStorage unavailable — still reload once */ }
      // Tell the SW (if registered) to drop its caches first so we
      // don't load the same stale chunk back from CacheStorage.
      try {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: "ds.clearCache" });
        }
      } catch(_) {}
      // Force a no-cache reload — \`location.reload(true)\` is
      // deprecated; setting \`location.href = location.href\` plus
      // a cache-busting hash also doesn't always bypass the disk
      // cache on iOS. The most reliable cross-browser idiom is
      // just \`location.reload()\` after the SW message above.
      setTimeout(function(){ try { location.reload(); } catch(_) {} }, 50);
      return true;
    }
    window.addEventListener("error", function(e){
      if (!e) return;
      // Capture-phase window error listeners receive non-bubbling Event objects
      // for DOM resource loads (<img>, <audio>, blocked third-party analytics
      // <script> tags). Only report first-party Next.js chunk script failures;
      // ignore third-party tracker/media blocks so they never spam "unknown error".
      if (e.target && e.target !== window) {
        var tag = (e.target.tagName || "").toUpperCase();
        var src = e.target.src || e.target.href || "";
        if (tag === "SCRIPT" && src.indexOf("/_next/static/") !== -1) {
          var chunkMsg = "ChunkLoadError: Failed to load script " + src;
          send({ source: "inline-onerror", message: chunkMsg, stack: "" });
          tryChunkReload(chunkMsg, "");
        }
        return;
      }
      var msg = (e.message || (e.error && e.error.message) || "").trim();
      var stk = (e.error && e.error.stack) || "";
      if (!msg || (msg === "Script error." && !stk && !e.lineno)) return;
      send({
        source: "inline-onerror",
        message: msg,
        stack: stk,
        line: e.lineno,
        column: e.colno
      });
      tryChunkReload(msg, stk);
    }, true);
    window.addEventListener("unhandledrejection", function(e){
      var reason = e && e.reason;
      var msg = (reason && (reason.message || String(reason))) || "unhandled rejection";
      var stk = (reason && reason.stack) || "";
      send({
        source: "inline-rejection",
        message: msg,
        stack: stk
      });
      tryChunkReload(msg, stk);
    });
    // Expose so React-side reporters can reuse the same transport.
    window.__dermaspaceReportError = send;
  } catch(_) {}
})();`,
          }}
        />
        {/* Warm up the two cross-origin CDNs that ship critical
            above-the-fold content, so the browser can start the TCP
            handshake + TLS negotiation in parallel with HTML parse.
            Without this the first hero image / analytics beacon paid
            the full ~200-300ms DNS + connect penalty on cold loads. */}
        <link
          rel="preconnect"
          href="https://hebbkx1anhila5yf.public.blob.vercel-storage.com"
          crossOrigin="anonymous"
        />
        <link
          rel="dns-prefetch"
          href="https://hebbkx1anhila5yf.public.blob.vercel-storage.com"
        />
        <link rel="preconnect" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="preconnect" href="https://analytics.dermaspaceng.com" />
        <link rel="dns-prefetch" href="https://analytics.dermaspaceng.com" />
        <link rel="icon" href="/favicon.png" type="image/png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Dermaspace" />
        <link
          rel="apple-touch-startup-image"
          href="/icons/apple-splash-1170x2532.png"
          media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/icons/apple-splash-1290x2796.png"
          media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "DaySpa",
                  "@id": "https://dermaspaceng.com/#victoria-island",
                  "name": "Dermaspace Esthetic and Wellness Centre - Victoria Island",
                  "url": "https://dermaspaceng.com/locations",
                  "telephone": "+2349061836625",
                  "priceRange": "₦₦",
                  "sameAs": [
                    "https://www.instagram.com/dermaspace.ng"
                  ],
                  "address": {
                    "@type": "PostalAddress",
                    "streetAddress": "237b Muri Okunola Street, Victoria Island",
                    "addressLocality": "Lagos",
                    "addressRegion": "Lagos",
                    "addressCountry": "NG"
                  },
                  "geo": {
                    "@type": "GeoCoordinates",
                    "latitude": 6.4318565,
                    "longitude": 3.4367421
                  },
                  "openingHoursSpecification": [
                    {
                      "@type": "OpeningHoursSpecification",
                      "dayOfWeek": ["Sunday", "Monday"],
                      "opens": "13:00",
                      "closes": "19:00"
                    },
                    {
                      "@type": "OpeningHoursSpecification",
                      "dayOfWeek": ["Tuesday", "Wednesday", "Thursday"],
                      "opens": "10:00",
                      "closes": "19:00"
                    },
                    {
                      "@type": "OpeningHoursSpecification",
                      "dayOfWeek": ["Friday", "Saturday"],
                      "opens": "10:00",
                      "closes": "22:00"
                    }
                  ]
                },
                {
                  "@type": "DaySpa",
                  "@id": "https://dermaspaceng.com/#ikoyi",
                  "name": "Dermaspace Esthetic and Wellness Centre - Ikoyi",
                  "url": "https://dermaspaceng.com/locations",
                  "telephone": "+2349013134945",
                  "priceRange": "₦₦",
                  "sameAs": [
                    "https://www.instagram.com/dermaspace.ng"
                  ],
                  "address": {
                    "@type": "PostalAddress",
                    "streetAddress": "9 Agbeke Rotinwa Close, Dolphin Extension Estate, Ikoyi",
                    "addressLocality": "Lagos",
                    "postalCode": "106104",
                    "addressRegion": "Lagos",
                    "addressCountry": "NG"
                  },
                  "openingHoursSpecification": [
                    {
                      "@type": "OpeningHoursSpecification",
                      "dayOfWeek": ["Tuesday", "Wednesday", "Thursday"],
                      "opens": "10:00",
                      "closes": "19:00"
                    },
                    {
                      "@type": "OpeningHoursSpecification",
                      "dayOfWeek": ["Friday", "Saturday"],
                      "opens": "10:00",
                      "closes": "22:00"
                    }
                  ]
                }
              ]
            }),
          }}
        />
        {/* ----------------------------------------------------------
         * Production console guard.
         *
         * Two things at once, both modelled directly on what
         * Facebook / LinkedIn / Discord / X ship today:
         *
         * 1) Defense-in-depth console silencer. `compiler.removeConsole`
         *    in next.config.mjs already strips our own console.log /
         *    info / debug / warn calls from the prod bundle, but third-
         *    party SDKs (Paystack, Mapbox, push libs, browser
         *    extensions injected into the page) routinely re-introduce
         *    them at runtime — and those calls can include partial
         *    user data, request payloads, session metadata. We
         *    monkey-patch the four noisy levels to no-ops as the
         *    FIRST thing that runs on the page so nothing downstream
         *    can leak. `error` stays intact so genuine exceptions
         *    still reach error reporting.
         *
         * 2) Self-XSS social-engineering warning. When a visitor
         *    opens DevTools we paint the famous "STOP!" banner
         *    telling them not to paste code into the console — the
         *    exact mitigation Facebook deployed in 2014 after
         *    attackers tricked users into pasting account-stealing
         *    snippets. We tag it as `console.error` so it survives
         *    the silencer above.
         *
         * Runs as an inline blocking script in <head> so it executes
         * BEFORE Next.js / React / any SDK can call into `console`.
         * In development we skip everything so engineers keep their
         * full DevTools workflow.
         * --------------------------------------------------------- */}
        <script
          id="ds-console-guard"
          dangerouslySetInnerHTML={{
            __html: `(function(){
  try {
    if (location.hostname === "localhost" || location.hostname === "127.0.0.1") return;
    var c = window.console;
    if (!c) return;
    // 1) Silence the non-error levels. We keep the original refs
    //    on window.__dsConsole in case a debugging engineer needs
    //    to temporarily restore them from the live page.
    var levels = ["log", "info", "debug", "warn", "trace", "table", "dir", "group", "groupCollapsed"];
    window.__dsConsole = {};
    levels.forEach(function(level){
      if (typeof c[level] === "function") {
        window.__dsConsole[level] = c[level].bind(c);
        c[level] = function(){};
      }
    });
    // 2) Self-XSS warning. Printed on first interaction so it
    //    catches the user the moment they peek at DevTools.
    var warned = false;
    function warn(){
      if (warned) return; warned = true;
      var title = "%cStop!";
      var titleStyle = "color:#7B2D8E;font-size:48px;font-weight:900;-webkit-text-stroke:1px #fff;font-family:system-ui,sans-serif;";
      var body = "%cThis is a browser feature intended for developers.\\n\\nIf someone told you to copy-paste something here to enable a Dermaspace feature, " +
                 "unlock a discount, or \\"hack\\" an account — it is a scam. Pasting code here can give an attacker full access to your account.\\n\\n" +
                 "If you are a developer and want to look around, that's fine — but never run code from an untrusted source.";
      var bodyStyle = "color:#1c1e21;font-size:14px;line-height:1.55;font-family:system-ui,sans-serif;";
      // Use the preserved reference so this survives the silencer.
      var err = (window.__dsConsole && window.__dsConsole.log) || c.error.bind(c);
      err(title, titleStyle, body, bodyStyle);
    }
    // Trigger the banner the first time DevTools is likely open —
    // we listen for the resize/key combo and also fire after a
    // short delay so just having DevTools docked still surfaces it.
    setTimeout(warn, 1500);
    window.addEventListener("resize", warn, { passive: true });
    window.addEventListener("keydown", function(e){
      // F12 / Cmd+Opt+I / Ctrl+Shift+I — the three universal
      // "open DevTools" shortcuts. We don't block them (we
      // can't, and shouldn't), we just take the opportunity to
      // surface the warning.
      if (e.key === "F12" || ((e.metaKey || e.ctrlKey) && e.altKey && (e.key === "i" || e.key === "I"))
          || ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "I" || e.key === "i" || e.key === "J" || e.key === "j" || e.key === "C" || e.key === "c"))) {
        warn();
      }
    }, true);
  } catch(_) {}
})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased" suppressHydrationWarning>
        {/* Third-party analytics load AFTER the page is interactive so
            they never compete with HTML parse / critical resource
            scheduling. GTM runs `afterInteractive` so tag firing still
            happens on first visit; Umami is marketing-tier telemetry
            and can wait until `lazyOnload` (fires after window `load`). */}
        <Script
          id="gtm-bootstrap"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-M2VSNSQZ');`,
          }}
        />
        {/* Must exist before Umami loads: skips /admin and /staff visits. */}
        <script dangerouslySetInnerHTML={{ __html: UMAMI_BEFORE_SEND_SCRIPT }} />
        <Script
          id="umami-analytics"
          strategy="lazyOnload"
          src="https://analytics.dermaspaceng.com/script.js"
          data-before-send={UMAMI_BEFORE_SEND}
          data-website-id="445ec8fd-afbf-4be8-a752-231e430eb49c"
        />
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe 
            src="https://www.googletagmanager.com/ns.html?id=GTM-M2VSNSQZ"
            height="0" 
            width="0" 
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
        {/* End Google Tag Manager (noscript) */}
        {/* Fingerprint JS agent starts once here, so every client
            component can read visitor data through `useVisitorData`
            without loading the agent again. */}
        <FingerprintClientProvider>
        <AuthProvider initialAuth={initialAuth}>
          <GeoProvider>
          {/* NotifyProvider wraps everything so any component in the
              tree (pages, modals, floating widgets) can call
              useNotify() to fire a branded success/error toast. Kept
              inside GeoProvider so existing geo-aware toasts-via-effect
              don't fire before the notification layer is mounted. */}
          <NotifyProvider>
            {/* Every floating "chrome" widget below is wrapped in its
                own RootErrorBoundary so a single widget crashing
                (bad pathname edge case, failed env var, stale
                localStorage etc.) cannot white-screen the entire
                site — a failing widget just disappears and the page
                keeps working. This is what fixed the "Application
                error" blank page on dermaspaceng.com. */}
            <RootErrorBoundary label="service-worker"><ServiceWorkerRegister /></RootErrorBoundary>
            <RootErrorBoundary label="slow-connection"><SlowConnectionBanner /></RootErrorBoundary>
            <RootErrorBoundary label="scroll-restore"><ScrollPositionRestore /></RootErrorBoundary>
            <RootErrorBoundary label="preloader"><Preloader /></RootErrorBoundary>
            <RootErrorBoundary label="location-banner"><LocationBanner /></RootErrorBoundary>
            {/* Admin-controlled, sticky-top notification banner. Only
                renders when an admin has flipped a banner to "active"
                in /admin/banners (per-audience: all / users / guests).
                Sits ABOVE every page (after the system banners above)
                and is dismissable per-banner via localStorage so we
                don't nag on every reload. */}
            <RootErrorBoundary label="site-banner"><SiteBanner /></RootErrorBoundary>
            <RootErrorBoundary label="incomplete-profile-banner"><IncompleteProfileBanner /></RootErrorBoundary>
            <RootErrorBoundary label="unverified-email-banner"><UnverifiedEmailBanner /></RootErrorBoundary>
            {/* One-time-per-user web push opt-in nudge. Self-gated:
                only shows for signed-in users on supported browsers
                that haven't already subscribed or dismissed it. Lives
                at the layout root so a user gets the same prompt no
                matter which page they land on. */}
            <RootErrorBoundary label="push-prompt"><PushSubscribePromptGate /></RootErrorBoundary>
            <BodyWrapper>
              {/* Belt-and-braces: `app/error.tsx` is the primary
                  catcher for route-segment crashes, but if a child
                  component throws synchronously during a *transition*
                  (e.g. just after the browser restores a stale
                  bfcache snapshot), Next.js can sometimes surface
                  the error before its route boundary mounts. The
                  RootErrorBoundary here means the page shell stays
                  visible no matter what — the user always sees the
                  bottom nav, the floating Derma AI launcher, and
                  the brand chrome instead of a blank screen. */}
              <RootErrorBoundary label="page-content">
                {children}
              </RootErrorBoundary>
            </BodyWrapper>
            <RootErrorBoundary label="mobile-nav"><MobileNav /></RootErrorBoundary>
            {/* ePrivacy / cookie consent banner — bottom-anchored,
                self-gated on a localStorage flag so it only ever
                shows on the first visit, and self-suppressed on
                /admin and /staff. Mounted here at the layout root
                (rather than inside a page) so it appears on every
                public surface and so the dismissal flag persists
                across navigation. Wrapped in its own error boundary
                so a stale-localStorage edge case can't take down
                the rest of the layout chrome. */}
            <RootErrorBoundary label="cookie-banner"><CookieBanner /></RootErrorBoundary>
            {/* ClientShell hosts AmbientMusic, BirthdayCelebration, and
                the Derma AI mount. Rendered as a client component so
                those `dynamic(..., { ssr: false })` imports are legal
                under Next.js 16. Each widget inside is wrapped in its
                own error boundary, so a single failure doesn't take
                down the rest of the chrome. */}
            <ClientShell />
            {/* Logs every public route change to /api/track/pageview so
                the admin user-detail page can render a real "Pages
                visited" timeline. Wrapped in Suspense because
                useSearchParams forces the tracker into a Suspense
                boundary in Next.js 15+. */}
            <Suspense fallback={null}>
              <PageViewTracker />
            </Suspense>
          </NotifyProvider>
        </GeoProvider>
        </AuthProvider>
        </FingerprintClientProvider>
        {/* Note: GTM (`gtm-bootstrap`) and Umami (`umami-analytics`)
            are loaded ONCE at the top of <body>, immediately after
            <noscript>. A duplicate set used to live here too, which
            booted GTM twice (causing duplicate `gtm.js` parses and
            duplicate dataLayer.push of `gtm.start`) and double-fired
            Umami pageviews. Removed — analytics initialise exactly
            once now. */}
      </body>
    </html>
  )
}
