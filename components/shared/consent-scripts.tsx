'use client'

import { useEffect } from 'react'
import { useConsent } from './consent-provider'
import { UMAMI_BEFORE_SEND, UMAMI_BEFORE_SEND_SCRIPT } from '@/lib/umami-before-send'

function script(id: string, src: string, attributes: Record<string, string> = {}) {
  if (document.getElementById(id)) return
  const node = document.createElement('script')
  node.id = id
  node.src = src
  node.async = true
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  document.head.appendChild(node)
}

export function ConsentScripts() {
  const { consent } = useConsent()
  useEffect(() => {
    if (consent?.analytics) {
      if (!document.getElementById('umami-before-send')) {
        const hook = document.createElement('script')
        hook.id = 'umami-before-send'
        hook.textContent = UMAMI_BEFORE_SEND_SCRIPT
        document.head.appendChild(hook)
      }
      script('umami-analytics', 'https://analytics.dermaspaceng.com/script.js', {
        'data-before-send': UMAMI_BEFORE_SEND,
        'data-website-id': '445ec8fd-afbf-4be8-a752-231e430eb49c',
      })
    }
    // An unaudited GTM container may contain both measurement and advertising.
    if (consent?.analytics && consent.marketing && !document.getElementById('gtm-bootstrap')) {
      const win = window as unknown as { dataLayer: unknown[] }
      win.dataLayer = win.dataLayer || []
      win.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
      script('gtm-bootstrap', 'https://www.googletagmanager.com/gtm.js?id=GTM-M2VSNSQZ')
    }
  }, [consent])
  return null
}
