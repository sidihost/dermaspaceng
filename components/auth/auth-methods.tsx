import { Fingerprint, Loader2 } from 'lucide-react'
import { XAuthButton } from '@/components/auth/x-auth-button'
import { cn } from '@/lib/utils'

type Provider = 'Google' | 'X' | 'Microsoft'

const GoogleIcon = () => (
  <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
)

const MicrosoftIcon = () => (
  <svg className="h-5 w-5" viewBox="0 0 23 23" aria-hidden="true">
    <path fill="#F25022" d="M1 1h10v10H1z" />
    <path fill="#7FBA00" d="M12 1h10v10H12z" />
    <path fill="#00A4EF" d="M1 12h10v10H1z" />
    <path fill="#FFB900" d="M12 12h10v10H12z" />
  </svg>
)

/** Every quick way in, on one row, then the "or with email" line. */
export function AuthMethods({
  mode,
  redirectTo,
  onStart,
  onError,
  onSuspended,
  passkey,
}: {
  mode: 'signin' | 'signup'
  redirectTo?: string
  onStart?: (provider: Provider) => void
  onError: (message: string) => void
  onSuspended?: (info: { appealToken?: string; email?: string }) => void
  passkey?: { loading: boolean; onClick: () => void }
}) {
  const verb = mode === 'signup' ? 'Sign up with' : 'Sign in with'
  const query = redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : ''
  return (
    <>
      <div className={cn('ds-rise grid gap-2', passkey ? 'grid-cols-4' : 'grid-cols-3')}>
        <a
          href={`/api/auth/google${query}`}
          onClick={() => onStart?.('Google')}
          aria-label={`${verb} Google`}
          className="ds-btn-plain ds-btn-tile"
        >
          <GoogleIcon />
          Google
        </a>
        <XAuthButton
          mode={mode}
          tile
          redirectTo={redirectTo}
          onStart={() => onStart?.('X')}
          onError={onError}
          onSuspended={onSuspended}
        />
        <a
          href={`/api/auth/microsoft${query}`}
          onClick={() => onStart?.('Microsoft')}
          aria-label={`${verb} Microsoft`}
          className="ds-btn-plain ds-btn-tile"
        >
          <MicrosoftIcon />
          Microsoft
        </a>
        {passkey && (
          <button
            type="button"
            onClick={passkey.onClick}
            disabled={passkey.loading}
            aria-busy={passkey.loading}
            aria-label={`${verb} Passkey`}
            className="ds-btn-plain ds-btn-tile"
          >
            {passkey.loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Fingerprint className="h-5 w-5 text-[#7B2D8E]" />
            )}
            Passkey
          </button>
        )}
      </div>
      <div className="my-4 flex items-center gap-4 text-sm text-gray-500 before:h-px before:flex-1 before:bg-gray-200 after:h-px after:flex-1 after:bg-gray-200">
        or with email
      </div>
    </>
  )
}
