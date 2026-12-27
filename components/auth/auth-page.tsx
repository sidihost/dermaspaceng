import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import Header from '@/components/layout/header'
import { AuthArt, type AuthSceneName } from '@/components/auth/auth-art'
import {
  AccentTitle,
  AuthBand,
  AuthButtonDisc,
  AuthHeading,
  AuthPanel,
  AuthTopBar,
} from '@/components/auth/auth-shell'

/**
 * One-screen account pages (password reset, appeals), laid out like sign-in:
 * the picture on top on phones and beside the content on desktop.
 */
export function AuthPage({
  scene,
  plain,
  accentText,
  line,
  picture = 'band',
  showSignIn = true,
  children,
}: {
  scene: AuthSceneName
  plain: string
  accentText: string
  /** Caption under the desktop picture. */
  line: string
  /** Phones: `tall` for pages with little on them, `band` for forms. */
  picture?: 'tall' | 'band' | 'slim'
  showSignIn?: boolean
  children: React.ReactNode
}) {
  return (
    <>
      <div className="hidden lg:block">
        <Header />
      </div>
      <main className="min-h-svh overflow-x-clip bg-white lg:grid lg:min-h-[calc(100vh-116px)] lg:grid-cols-2">
        <section className="mx-auto w-full max-w-[600px] px-5 pb-6 pt-4 sm:pt-6 lg:flex lg:max-w-[488px] lg:flex-col lg:justify-center lg:py-6">
          <AuthTopBar {...(showSignIn ? { href: '/signin', label: 'Sign in' } : {})} />
          {picture === 'tall' ? (
            <AuthArt
              scene={scene}
              layout="card"
              className="mt-[clamp(28px,5svh,44px)] h-[clamp(140px,31svh,270px)] rounded-[26px] lg:hidden"
            >
              <AuthHeading
                key={plain}
                className="mb-auto mt-[clamp(16px,3svh,26px)] flex max-w-[52%] flex-col text-[clamp(25px,7.4vw,32px)] leading-[1.1] sm:text-5xl"
              >
                <AccentTitle plain={plain} accentText={accentText} inherit />
              </AuthHeading>
            </AuthArt>
          ) : (
            <AuthBand scene={scene} plain={plain} accentText={accentText} slim={picture === 'slim'} />
          )}
          <div key={plain + accentText} className="ds-step mt-5 lg:mt-0">
            <AuthHeading className="mb-3 hidden text-4xl text-gray-900 lg:block">
              <AccentTitle plain={plain} accentText={accentText} />
            </AuthHeading>
            {children}
          </div>
        </section>
        <AuthPanel scene={scene} plain={plain} accentText={accentText} line={line} />
      </main>
    </>
  )
}

export function AuthLead({ children }: { children: React.ReactNode }) {
  return <p className="mb-5 text-pretty text-[15px] leading-relaxed text-gray-600">{children}</p>
}

export function AuthAlert({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="mb-4 break-words rounded-xl border border-[#7B2D8E]/20 bg-[#7B2D8E]/5 p-3.5 text-sm text-[#7B2D8E]"
    >
      {children}
    </div>
  )
}

const FIELD =
  'w-full rounded-xl border border-gray-200 text-base text-gray-900 placeholder:text-gray-400 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 sm:text-sm'

export function AuthField({
  label,
  icon: Icon,
  action,
  id,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  icon: LucideIcon
  action?: React.ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-gray-700">
        {label}
      </label>
      <div className="group relative">
        <Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 transition-colors group-focus-within:text-[#7B2D8E]" />
        <input
          id={id}
          {...input}
          className={`${FIELD} py-3 pl-10 ${action ? 'pr-12' : 'pr-3'} ${input.readOnly ? 'cursor-default bg-[#F9F5FB]' : 'bg-white'}`}
        />
        {action}
      </div>
    </div>
  )
}

export function AuthTextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${FIELD} block resize-y bg-white px-3.5 py-3 leading-relaxed`} />
}

/** The main action when it leads to another page. */
export function AuthLinkButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="ds-btn text-sm font-semibold">
      {children}
      <AuthButtonDisc />
    </Link>
  )
}
