import Link from 'next/link'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import { Check, ArrowRight, Calendar, MessageCircle } from 'lucide-react'

const NEXT_STEPS = [
  'Our team will call you to confirm your appointment time',
  'Receive a personalized skin analysis at your chosen branch',
  'Get expert treatment recommendations tailored to your needs',
]

export default function ConsultationSuccessPage() {
  return (
    <>
      <Header />
      <main className="flex min-h-screen items-center justify-center bg-[#FBF9FC] py-14 sm:py-20">
        <div className="mx-auto w-full max-w-md px-4">
          <div className="text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#7B2D8E] text-white">
              <Check className="h-7 w-7" strokeWidth={2.5} />
            </span>
            <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B2D8E]">
              Free consultation
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-gray-900 sm:text-4xl">
              Consultation Booked!
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-gray-600 text-pretty sm:text-[15px]">
              Thank you for booking a free consultation. Our skincare expert will contact you within 24 hours to schedule your personalized session.
            </p>
          </div>

          {/* What to Expect */}
          <div className="mt-8 rounded-3xl border border-gray-100 bg-white p-6">
            <h2 className="text-[15px] font-semibold text-gray-900">What happens next?</h2>
            <ol className="mt-4 space-y-4">
              {NEXT_STEPS.map((text, i) => (
                <li key={text} className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#7B2D8E]/10 text-xs font-semibold text-[#7B2D8E]">
                    {i + 1}
                  </span>
                  <p className="pt-1 text-sm text-gray-600">{text}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Quick Actions */}
          <div className="mt-6 space-y-3">
            <Link
              href="/booking"
              className="group flex h-14 w-full items-center justify-between rounded-full bg-[#7B2D8E] px-6 text-white transition-colors hover:bg-[#5A1D6A]"
            >
              <span className="flex items-center gap-3">
                <Calendar className="h-5 w-5" />
                <span className="text-sm font-semibold">Book a Treatment Now</span>
              </span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              href="https://wa.me/+2349061836625"
              target="_blank"
              className="group flex h-14 w-full items-center justify-between rounded-full border border-gray-200 bg-white px-6 transition-colors hover:border-[#7B2D8E]/40"
            >
              <span className="flex items-center gap-3">
                <MessageCircle className="h-5 w-5 text-[#7B2D8E]" />
                <span className="text-sm font-semibold text-gray-900">Questions? Chat on WhatsApp</span>
              </span>
              <ArrowRight className="h-4 w-4 text-gray-400 transition-all group-hover:translate-x-1 group-hover:text-[#7B2D8E]" />
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
