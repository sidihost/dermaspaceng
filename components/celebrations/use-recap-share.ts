'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNotify } from '@/components/shared/notify'
import type { RecapPayload } from '@/lib/birthday'
import {
  buildCelebrationShareText,
  type CelebrationOccasion,
  type OccasionThemeCopy,
} from '@/lib/celebrations'
import { buildShareData, shareCardFileName, shareCardImageUrl } from '@/lib/recap-share-card'

export type ShareStatus = 'idle' | 'preparing' | 'copied' | 'shared' | 'saved'

function saveFile(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Shares the recap card as a picture. The picture is fetched as soon as the
 * story opens, because Safari only shows the share sheet straight from the tap.
 */
export function useRecapShare(
  occasion: CelebrationOccasion,
  recap: RecapPayload,
  theme: OccasionThemeCopy,
) {
  const notify = useNotify()
  const [status, setStatus] = useState<ShareStatus>('idle')
  const fileRef = useRef<File | null>(null)
  const pendingRef = useRef<Promise<File | null> | null>(null)
  const busyRef = useRef(false)

  const loadPicture = useCallback(() => {
    if (fileRef.current) return Promise.resolve(fileRef.current)
    if (pendingRef.current) return pendingRef.current
    const token = new URLSearchParams(window.location.search).get('token')
    const abort = new AbortController()
    const timer = window.setTimeout(() => abort.abort(), 20_000)
    const pending = fetch(shareCardImageUrl(occasion, token), {
      credentials: 'include',
      cache: 'no-store',
      signal: abort.signal,
    })
      .then(async (res) => {
        if (!res.ok || !res.headers.get('content-type')?.startsWith('image/png')) return null
        const blob = await res.blob()
        fileRef.current = new File([blob], shareCardFileName(occasion), { type: 'image/png' })
        return fileRef.current
      })
      .catch(() => null)
      .finally(() => {
        window.clearTimeout(timer)
        pendingRef.current = null
      })
    pendingRef.current = pending
    return pending
  }, [occasion])

  useEffect(() => {
    void loadPicture()
  }, [loadPicture])

  const finish = useCallback((next: ShareStatus) => {
    setStatus(next)
    window.setTimeout(() => setStatus('idle'), 2600)
  }, [])

  const share = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    const text = buildCelebrationShareText(occasion, recap)
    const url = window.location.origin
    const copyText = async () => {
      try {
        await navigator.clipboard.writeText(`${text}\n${url}`)
        return true
      } catch {
        return false
      }
    }

    try {
      let file = fileRef.current
      if (!file) {
        setStatus('preparing')
        file = await loadPicture()
        setStatus('idle')
      }

      const canShare = typeof navigator.share === 'function'
      const canSharePicture =
        file !== null &&
        canShare &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })

      // A browser that shares text but not pictures still gets both: the
      // picture is saved, then the text goes to the share sheet as before.
      if (canShare && file && !canSharePicture) saveFile(file)

      if (canShare) {
        await navigator.share(
          buildShareData(canSharePicture ? file : null, {
            title: theme.share.shareTitle,
            text,
            url,
          }),
        )
        notify.success(theme.share.shareTitle, 'Thanks for sharing your Dermaspace story.')
        finish('shared')
        return
      }

      if (file) {
        // No share sheet here: save the picture and copy the line of text.
        saveFile(file)
        const copied = await copyText()
        notify.success(
          'Your card is saved',
          copied
            ? 'The picture is in your downloads and the text is copied, ready to paste.'
            : 'The picture is in your downloads, ready to post anywhere.',
        )
        finish('saved')
        return
      }

      if (await copyText()) {
        notify.success(theme.share.toastTitle, theme.share.toastSubtitle)
        finish('copied')
        return
      }
      notify.info('Ready to share', text)
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      if (err instanceof Error && err.name === 'NotAllowedError' && fileRef.current) {
        // The tap ran out while the picture was loading. It is ready now.
        notify.info('Your card is ready', 'Tap Share once more to send it.')
        return
      }
      if (fileRef.current) {
        saveFile(fileRef.current)
        notify.success('Your card is saved', 'The picture is in your downloads, ready to post anywhere.')
        finish('saved')
        return
      }
      notify.info('Ready to share', text)
    } finally {
      busyRef.current = false
    }
  }, [finish, loadPicture, notify, occasion, recap, theme])

  return { share, status }
}
