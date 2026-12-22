export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="var(--rose)" aria-hidden="true">
      <path d="M3 3h4v3h3V3h4v3h3V3h4v8l-2 2v8H5v-8l-2-2zm7 12v6h4v-6a2 2 0 0 0-4 0z" />
    </svg>
  );
}
