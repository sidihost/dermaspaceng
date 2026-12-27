import styles from './laser.module.css'

function Wing() {
  return (
    <g className={styles.wing}>
      <path d="M1 1C14 0 31 6 33 18c1 11-10 17-19 10C7 22 3 12 1 5Z" fill="#C79BDB" />
      <path d="M1-3C6-22 26-40 44-36c7 2 4 16-3 26C33 1 14 5 1 2Z" fill="#F6EEF9" />
      <path
        d="M2-2C14-12 28-24 41-32M2-1C15-6 29-10 39-12M2 3c9 5 19 10 27 13M2 4c5 8 10 15 15 22"
        fill="none"
        stroke="#7B2D8E"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <path d="M44-36c7 2 4 16-3 26 1-10 0-18-6-24 3-1 6-2 9-2Z" fill="#7B2D8E" />
    </g>
  )
}

/** Seen from above, wings opening and closing. The clinic's logo is a butterfly. */
export function Butterfly({ flying = false, className = '' }: { flying?: boolean; className?: string }) {
  return (
    <svg viewBox="-52 -42 104 78" className={`${className} ${flying ? styles.flying : ''}`} aria-hidden="true">
      <g transform="scale(-1 1)">
        <Wing />
      </g>
      <Wing />
      <path d="M-1-9C-3-17-7-21-11-23M1-9C3-17 7-21 11-23" fill="none" stroke="#2C0D34" strokeWidth={1.3} strokeLinecap="round" />
      <ellipse cy={3} rx={2.6} ry={13} fill="#2C0D34" />
    </svg>
  )
}
