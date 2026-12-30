import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { ShareCardPicture } from '@/components/celebrations/share-card-picture'
import { OccasionScene } from '@/components/celebrations/art'
import { DermaspaceEmblem } from '@/components/shared/dermaspace-emblem'
import { getCurrentUser } from '@/lib/auth'
import { hasRecapHistory } from '@/lib/birthday'
import { getBirthdayRecapForUser } from '@/lib/birthday-recap'
import { evaluateCelebrationAccess } from '@/lib/celebration-tokens'
import { getCelebrationThemeCopy, type CelebrationOccasion } from '@/lib/celebrations'
import { sql } from '@/lib/db'
import { getFestiveState } from '@/lib/feature-flags'
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  getShareCardColors,
  getShareCardContent,
} from '@/lib/recap-share-card'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// The card carries a customer's name and visits, so no cache may keep it.
const PRIVATE = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }

const refuse = (status: number) => new Response(null, { status, headers: PRIVATE })

/**
 * The signed-in customer's own recap card as a 1080x1920 picture. Opens and
 * closes with the story itself: same session, same token, same season.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const occasion = params.get('occasion') as CelebrationOccasion | null
  if (occasion !== 'birthday' && occasion !== 'christmas' && occasion !== 'new-year') {
    return refuse(404)
  }

  const user = await getCurrentUser()
  if (!user) return refuse(401)

  try {
    let dobIso: string | null = null
    let festiveEnabled = false
    if (occasion === 'birthday') {
      const rows = await sql`
        SELECT TO_CHAR(date_of_birth, 'YYYY-MM-DD') AS dob
        FROM users
        WHERE id = ${user.id}
        LIMIT 1
      `
      dobIso = (rows[0]?.dob as string | null) ?? null
    } else if (occasion === 'christmas') {
      festiveEnabled = (await getFestiveState()).enabled === true
    }

    const access = evaluateCelebrationAccess({
      occasion,
      userId: user.id,
      dobIso,
      festiveEnabled,
      token: params.get('token'),
    })
    if (!access.allowed) return refuse(403)

    const recap = await getBirthdayRecapForUser(user)
    if (!hasRecapHistory(recap)) return refuse(403)

    const content = getShareCardContent(recap, getCelebrationThemeCopy(occasion, recap))
    const colors = getShareCardColors(occasion)

    const [{ renderToStaticMarkup }, playfair, lexend] = await Promise.all([
      import('react-dom/server'),
      readFile(join(process.cwd(), 'assets/fonts/PlayfairDisplay-Bold.ttf')),
      readFile(join(process.cwd(), 'assets/fonts/LexendDeca-Medium.ttf')),
    ])
    const toImage = (markup: string) =>
      `data:image/svg+xml;base64,${Buffer.from(markup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')).toString('base64')}`

    const image = new ImageResponse(
      (
        <ShareCardPicture
          content={content}
          colors={colors}
          scene={toImage(renderToStaticMarkup(<OccasionScene occasion={occasion} />))}
          emblem={toImage(
            renderToStaticMarkup(<DermaspaceEmblem />).replaceAll('currentColor', colors.text),
          )}
        />
      ),
      {
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        fonts: [
          { name: 'Playfair Display', data: playfair, weight: 700, style: 'normal' },
          { name: 'Lexend Deca', data: lexend, weight: 500, style: 'normal' },
        ],
      },
    )
    // Finish drawing here, so a failure is an error and not a broken picture.
    return new Response(await image.arrayBuffer(), {
      headers: { ...PRIVATE, 'Content-Type': 'image/png' },
    })
  } catch (error) {
    console.error('[celebrations] share card failed', error)
    return refuse(500)
  }
}
