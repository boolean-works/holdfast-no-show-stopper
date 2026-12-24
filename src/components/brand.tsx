/** Holdfast's mark: a holdfast is the root that anchors kelp to rock. One stem, three roots, gripping a base line. */
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#24573f" />
      <path d="M16 5c-2.6 2.8-2.6 6.2 0 9.4 2.6 3.2 2.6 6.2 0 8.6" fill="none" stroke="#f4ecdc" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 23c-1.8 0-4.4.6-6 3M16 23c1.8 0 4.4.6 6 3M16 23v3.2" fill="none" stroke="#f4ecdc" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}
