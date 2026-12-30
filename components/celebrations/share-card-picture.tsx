import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_SITE,
  SHARE_CARD_WIDTH,
  shareCardOwnerSize,
  type ShareCardContent,
  type getShareCardColors,
} from '@/lib/recap-share-card'

const WINDOW_WIDTH = 936
const WINDOW_HEIGHT = 940

/**
 * The share card as a picture (next/og, so inline styles only). Same layout
 * as ShareCard in recap-slides.tsx: change them together.
 */
export function ShareCardPicture({
  content,
  colors,
  scene,
  emblem,
}: {
  content: ShareCardContent
  colors: ReturnType<typeof getShareCardColors>
  scene: string
  emblem: string
}) {
  const sceneHeight = (WINDOW_WIDTH * 440) / 360
  return (
    <div
      style={{
        width: SHARE_CARD_WIDTH, height: SHARE_CARD_HEIGHT, display: 'flex', flexDirection: 'column', alignItems: 'center',
        backgroundColor: colors.ground, color: colors.text, fontFamily: 'Lexend Deca', position: 'relative',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={emblem} alt="" width={104} height={104} style={{ position: 'absolute', left: 72, top: 188 }} />
      <div
        style={{
          position: 'absolute', right: 72, top: 188, display: 'flex', flexDirection: 'column', alignItems: 'flex-end',
          fontFamily: 'Playfair Display', fontSize: 50, lineHeight: 1.1,
        }}
      >
        {content.tag.split(' ').map((word) => (
          <div key={word} style={{ display: 'flex' }}>{word}</div>
        ))}
      </div>

      <div
        style={{
          marginTop: 188, width: WINDOW_WIDTH, height: WINDOW_HEIGHT, display: 'flex', overflow: 'hidden', position: 'relative',
          borderTopLeftRadius: WINDOW_WIDTH / 2, borderTopRightRadius: WINDOW_WIDTH / 2,
          borderBottomLeftRadius: 56, borderBottomRightRadius: 56, border: `10px solid ${colors.frame}`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={scene} alt="" width={WINDOW_WIDTH} height={sceneHeight} style={{ position: 'absolute', left: -10, bottom: -10 }} />
      </div>

      <div
        style={{
          marginTop: 34, display: 'flex', flexDirection: 'column', alignItems: 'center',
          fontFamily: 'Playfair Display', lineHeight: 1.08, letterSpacing: '-0.01em',
        }}
      >
        <div style={{ display: 'flex', fontSize: shareCardOwnerSize(content.owner), whiteSpace: 'nowrap' }}>{content.owner}</div>
        <div style={{ display: 'flex', fontSize: 100, whiteSpace: 'nowrap' }}>{content.title}</div>
      </div>

      <div style={{ marginTop: 40, width: WINDOW_WIDTH, display: 'flex', borderTop: `3px solid ${colors.line}`, paddingTop: 34 }}>
        {content.facts.map((fact, i) => (
          <div
            key={fact.label}
            style={{
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
              borderLeft: i === 0 ? 'none' : `3px solid ${colors.line}`,
            }}
          >
            <div style={{ display: 'flex', fontFamily: 'Playfair Display', fontSize: 92, lineHeight: 1 }}>{fact.value}</div>
            <div style={{ display: 'flex', marginTop: 12, fontSize: 38, color: colors.soft }}>{fact.label}</div>
          </div>
        ))}
      </div>

      {content.favourite && (
        <div style={{ marginTop: 26, width: WINDOW_WIDTH, display: 'flex', justifyContent: 'center', fontSize: 36, lineHeight: 1.25, color: colors.soft, textAlign: 'center' }}>
          {`Favourite: ${content.favourite}`}
        </div>
      )}

      <div style={{ position: 'absolute', bottom: 80, display: 'flex', fontSize: 40, letterSpacing: '0.02em' }}>{SHARE_CARD_SITE}</div>
    </div>
  )
}
