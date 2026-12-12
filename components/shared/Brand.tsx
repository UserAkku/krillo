/**
 * The Krillo mark: a solid form with one corner cut away and the missing piece
 * sitting just outside it - the part of the site that is leaking, marked.
 * Two shapes only, one colour, so it holds at 16px and drops onto the orange
 * field, the dark card or plain white without a second version.
 */
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M7.2 2H16.6c.8 0 1.55.32 2.1.88l6.42 6.42c.56.56.88 1.32.88 2.1V21a5 5 0 0 1-5 5H7.2a5.2 5.2 0 0 1-5.2-5.2V7.2A5.2 5.2 0 0 1 7.2 2Z"
      />
    </svg>
  );
}

export function Brand({ size = 26, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`brand-lockup ${className}`.trim()}>
      <BrandMark size={size} />
      <span className="brand-word">krillo</span>
    </span>
  );
}
