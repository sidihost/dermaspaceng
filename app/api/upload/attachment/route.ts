import { NextRequest, NextResponse } from 'next/server'
import { uploadToR2 } from '@/lib/r2-upload'
import { getCurrentUser } from '@/lib/auth'

/**
 * Attachment upload endpoint for support tickets & consultations.
 *
 * Unlike /api/upload/r2 (admin-only, images-only, used by the blog editor)
 * this route accepts ANY authenticated user — customers need it to attach
 * screenshots/PDFs to their ticket and consultation replies — and allows
 * common image types plus PDF. Files land in Cloudflare R2 under support/.
 */



const ALLOWED_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
]

const MAX_SIZE = 10 * 1024 * 1024 // 10MB

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const folder = (formData.get('folder') as string) || 'support'

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file type. Allowed: images and PDF.' },
        { status: 400 }
      )
    }

    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: 'File too large. Maximum size is 10MB.' },
        { status: 400 }
      )
    }

    // Sanitize the folder to a safe slug so callers can't traverse paths.
    const safeFolder = folder.replace(/[^a-z0-9/_-]/gi, '').replace(/^\/+|\/+$/g, '') || 'support'

    const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '')
    const timestamp = Date.now()
    const randomId = Math.random().toString(36).substring(2, 10)
    const fileName = `${safeFolder}/${timestamp}-${randomId}.${ext}`

    const publicUrl = await uploadToR2(fileName, file)

    return NextResponse.json({
      success: true,
      url: publicUrl,
      name: file.name,
      type: file.type,
      size: file.size,
      fileName,
    })
  } catch (error) {
    console.error('[Attachment Upload Error]', error)
    return NextResponse.json(
      { error: 'Upload failed. Please try again.' },
      { status: 500 }
    )
  }
}
