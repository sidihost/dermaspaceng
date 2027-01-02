import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import { CookieSettingsButton } from '@/components/shared/cookie-banner'

export const metadata = { title: 'Cookie choices | Dermaspace' }

export default function CookiesPage() {
  return <>
    <Header />
    <main className="mx-auto max-w-3xl px-6 py-24 text-gray-800">
      <h1 className="text-3xl font-semibold text-[#5A1D6A]">Cookies & your choices</h1>
      <p className="mt-5 leading-relaxed">Essential cookies support sign-in, security and bookings. Optional tools stay off until you agree. Rejecting them does not affect access to these services.</p>
      <h2 className="mt-8 text-xl font-semibold">Choose each purpose</h2>
      <ul className="mt-4 list-disc space-y-4 pl-5 text-sm leading-relaxed">
        <li><strong>Analytics & page history:</strong> Our own visit counter measures visits. Google Analytics and Microsoft Clarity may also run when enabled by site administrators. Signup-step analytics may include your entered name and email. Page visits can be linked to your signed-in customer profile and viewed by authorised staff.</li>
        <li><strong>Our own session replay:</strong> When enabled, analytics consent also allows masked recordings of public-page clicks, scrolls and page changes, linked to your signed-in customer profile when available. Only admins can replay them. All text and input values are hidden before upload; account, health, consultation, booking, chat, payment and sign-in pages are excluded. Recordings are compressed and kept in our own database, not an outside replay service, for the period chosen by admins (7 days by default, at most 30). Withdrawing stops future recording; existing recordings expire automatically or can be deleted by an admin. Database backups follow their separate retention policy.</li>
        <li><strong>Marketing & third-party chat:</strong> Meta and TikTok advertising pixels and Tawk chat may run when enabled. Google Tag Manager and custom script plugins run only if both analytics and marketing are allowed, because they may contain either kind of tracking.</li>
        <li><strong>Device recognition:</strong> Fingerprint identifies this browser only when you visit the integration-check page with this purpose enabled. It is not required for sign-in or booking.</li>
      </ul>
      <h2 className="mt-8 text-xl font-semibold">Change or withdraw</h2>
      <p className="mt-4 text-sm leading-relaxed">Your choice, its version and timestamp are saved in this browser in the ds_consent cookie and ds.cookies.preferences local storage for 180 days. The ds.cookies.consent compatibility flag only tells our separate notification prompt that a decision has been made. Old or expired choices require a fresh decision. Every optional purpose defaults to off.</p>
      <p className="mt-4 text-sm leading-relaxed">When you are signed in and account saving is available, your choice is also saved with your account so it can follow you to another device. The newest valid choice is used without restarting the 180-day period. If account saving is unavailable, your browser copy continues to work and is retried when you reconnect or next sign in. Signing out clears the account&apos;s choice from the active browser cookie so the next person does not inherit it.</p>
      <p className="mt-4 text-sm leading-relaxed">Cookie settings is in the site footer, at the end of this page and, when you are signed in, in your account under Settings, Permissions. Withdrawing reloads the page to stop running optional scripts and clears known optional identifiers that this site can access. It keeps your sign-in and bookings. It cannot erase previous records or delete third-party/HttpOnly cookies; your browser can manage those cookies. No earlier browsing is backfilled when you later agree. Browser notification permission is separate.</p>
      <p className="mt-4 text-sm leading-relaxed">Providers may process data outside Nigeria. Contact info@dermaspaceng.com for provider, retention and international-transfer safeguards, or to exercise your data rights. See our <a href="/privacy" className="text-[#5A1D6A] underline">Privacy Policy</a> for the controller, rights and complaint process. Necessary hosting, security and error diagnostics still operate without optional consent.</p>
      <CookieSettingsButton className="mt-8 min-h-11 rounded-full border border-[#7B2D8E] px-6 text-sm font-medium text-[#5A1D6A]" />
    </main>
    <Footer />
  </>
}
