export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 30"
      fill="none"
      aria-hidden="true"
    >
      {/* Silhouette géométrique flat inspirée du pic/bastion en haut du rail pétrole */}
      <path
        d="M3 26L14 6L21.5 18.5L25.5 12L33 26H3Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
      <path
        d="M9.5 15L14 17.5L18 14L21.5 18.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
