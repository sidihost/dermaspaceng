import {
  changedPreferences,
  type CustomerPreferences,
  type PreferencePatch,
} from './customer-preferences'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed' | 'signed-out'
export type SaveResult = 'ok' | 'failed' | 'signed-out'

/**
 * Saves answers as they are tapped. Requests go one at a time, so a slow early
 * save can never land after a later one, and a failed save keeps the answers
 * and is sent again with whatever changed since.
 */
export function createPreferenceSaver({
  initial,
  send,
  onStatus,
  wait = 500,
}: {
  initial: CustomerPreferences
  send: (patch: PreferencePatch) => Promise<SaveResult>
  onStatus: (status: SaveStatus) => void
  wait?: number
}) {
  let saved = initial
  let wanted = initial
  let sending = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const isPending = () => Object.keys(changedPreferences(saved, wanted)).length > 0

  async function flush(): Promise<void> {
    clearTimeout(timer)
    if (sending) return
    if (!isPending()) return
    sending = true
    let result: SaveResult = 'ok'
    while (result === 'ok' && isPending()) {
      onStatus('saving')
      const target = wanted
      result = await send(changedPreferences(saved, target)).catch(() => 'failed' as const)
      if (result === 'ok') saved = target
    }
    sending = false
    onStatus(result === 'ok' ? 'saved' : result)
  }

  return {
    flush,
    isPending,
    change(next: CustomerPreferences) {
      wanted = next
      clearTimeout(timer)
      if (!isPending() && !sending) {
        onStatus('saved')
        return
      }
      onStatus('saving')
      timer = setTimeout(() => void flush(), wait)
    },
  }
}
