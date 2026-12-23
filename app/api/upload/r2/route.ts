import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { uploadToR2 } from '@/lib/r2-upload'
import { getCurrentUser } from '@/lib/auth'



const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

const SAFE_FOLDER_RE = /^[a-z0-9_-]{1,32}$/i
const MAX_SIZE = 10 * 1024 * 1024 // 10MB

export async function POST(req: NextRequest) {
  try {
    // Check authentication - must be admin or staff
    const user = await getCurrentUser()
    if (!user || (user.role !== 'admin' && user.role !== 'staff')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const rawFolder = ((formData.get('folder') as string | null) ?? 'blog').trim()

    if (!SAFE_FOLDER_RE.test(rawFolder)) {
      return NextResponse.json(
        { error: 'Invalid upload folder name' },
        { status: 400 }
      )
    }
    const folder = rawFolder.toLowerCase()

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const ext = MIME_TO_EXT[file.type]
    if (!ext) {
      return NextResponse.json(
        { error: 'Invalid file type. Allowed: JPEG, PNG, GIF, WebP' },
        { status: 400 }
      )
    }

    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: 'File too large. Maximum size is 10MB' },
        { status: 400 }
      )
    }

    // Generate unique filename
    const timestamp = Date.now()
    const randomId = crypto.randomBytes(12).toString('hex')
    const fileName = `${folder}/${timestamp}-${randomId}.${ext}`

    const publicUrl = await uploadToR2(fileName, file)

    return NextResponse.json({
      success: true,
      url: publicUrl,
      fileName,
    })
  } catch (error) {
    console.error('[R2 Upload Error]', error)
    return NextResponse.json(
      { error: 'Upload failed. Please try again.' },
      { status: 500 }
    )
  }
}
