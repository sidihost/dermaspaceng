import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import {
  BIRTHDAY_FLYER_TOP_HEIGHT,
  BIRTHDAY_FLYER_WIDTH,
  birthdayFlyerNameSize,
  verifiedBirthdayFlyerName,
} from '@/lib/birthday-flyer'

export const runtime = 'nodejs'

/** Top half of the birthday email flyer. See lib/birthday-flyer.ts. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const belated = params.get('belated') === '1'
  const greeting = belated ? 'Happy belated birthday' : 'Happy birthday'
  const name = verifiedBirthdayFlyerName(params.get('name'), params.get('sig'))
  const [font, playfair, logo] = await Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/LexendDeca-ExtraBold.ttf')),
    readFile(join(process.cwd(), 'assets/fonts/PlayfairDisplay-ExtraBoldItalic.ttf')),
    readFile(join(process.cwd(), 'public/images/dermaspace-logo.png'), 'base64'),
  ])

  const nameSize = name ? birthdayFlyerNameSize(name) : 0
  // Smaller names carry less built-in space, so keep them clear of the headline's tails.
  const nameGap = Math.round((230 - nameSize) * 0.2)

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center',
          backgroundColor: '#7B2D8E', color: '#ffffff', fontFamily: 'Lexend Deca', position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute', left: 0, top: 0, display: 'flex', backgroundColor: '#ffffff',
            padding: '38px 45px 29px 54px', borderBottomRightRadius: 50,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${logo}`} alt="" width={300} />
        </div>
        <div style={{ position: 'absolute', right: 54, top: 50, display: 'flex', fontSize: 29 }}>
          Victoria Island | Ikoyi
        </div>
        <div
          style={{
            marginTop: 160, height: 350, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', letterSpacing: '-0.03em', lineHeight: 1,
          }}
        >
          <div style={{ display: 'flex', fontFamily: 'Playfair Display', fontStyle: 'italic', fontWeight: 800, fontSize: belated ? 86 : 112, whiteSpace: 'nowrap' }}>{`${greeting}${name ? ',' : '.'}`}</div>
          {name && (
            <div style={{ display: 'flex', marginTop: nameGap, fontSize: nameSize, letterSpacing: '-0.05em', lineHeight: 1.02, whiteSpace: 'nowrap' }}>{`${name}.`}</div>
          )}
        </div>
      </div>
    ),
    {
      width: BIRTHDAY_FLYER_WIDTH,
      height: BIRTHDAY_FLYER_TOP_HEIGHT,
      fonts: [
        { name: 'Lexend Deca', data: font, weight: 800, style: 'normal' },
        { name: 'Playfair Display', data: playfair, weight: 800, style: 'italic' },
      ],
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
    },
  )
}
