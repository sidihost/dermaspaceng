import { NextRequest, NextResponse } from 'next/server'
import { resolveLiveVoice } from '@/lib/derma-live-voices'

/** Fish Audio TTS for previews, Speak, auto-read and Live replies.
 * Mistral remains responsible for transcription and chat, not spoken output.
 * Body: { text: string, voice?: catalog slug }. Unknown slugs use Yvonne.
 */
export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(request: NextRequest) {
  let body: { text?: unknown; voice?: unknown } | null
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  if (!body || typeof body.text !== 'string' || !body.text.trim()) {
    return NextResponse.json({ error: 'Text is required' }, { status: 400 })
  }

  const apiKey = process.env.FISH_API_KEY?.trim()
  const resolved = resolveLiveVoice(typeof body.voice === 'string' ? body.voice : null)
  if (!apiKey || !resolved.fishReferenceId) {
    return NextResponse.json(
      { error: 'Voice generation not configured. Set FISH_API_KEY and the selected FISH_VOICE_<SLUG>.' },
      { status: 503 },
    )
  }

  try {
    const audio = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        model: process.env.FISH_TTS_MODEL?.trim() || 's3-pro',
      },
      body: JSON.stringify({
        text: body.text.slice(0, 4000),
        reference_id: resolved.fishReferenceId,
        format: 'mp3',
      }),
      signal: AbortSignal.timeout(25_000),
      cache: 'no-store',
    })
    if (!audio.ok) {
      // Never forward provider bodies: they may contain account details.
      console.error('Fish Audio TTS request failed:', audio.status)
      return NextResponse.json({ error: 'Voice generation failed' }, { status: 502 })
    }
    const contentType = audio.headers.get('content-type')?.split(';')[0].trim()
    if (contentType !== 'audio/mpeg' && contentType !== 'audio/mp3' && contentType !== 'application/octet-stream') {
      return NextResponse.json({ error: 'Voice generation failed' }, { status: 502 })
    }
    const buffer = await audio.arrayBuffer()
    if (!buffer.byteLength) {
      return NextResponse.json({ error: 'Voice generation failed' }, { status: 502 })
    }
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': buffer.byteLength.toString(),
        'Cache-Control': 'private, max-age=60',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Voice generation failed' }, { status: 502 })
  }
}
