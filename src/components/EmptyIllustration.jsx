export function EmptyIllustration({ variant = "domain" }) {
  return (
    <svg
      className="empty-svg"
      width="160"
      height="120"
      viewBox="0 0 160 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="80" cy="60" r="48" fill="var(--brand-primary-light)" />
      <circle cx="122" cy="30" r="14" fill="var(--brand-secondary-light)" />
      <circle cx="34" cy="88" r="10" fill="var(--brand-accent-light)" />
      <rect x="34" y="34" width="92" height="58" rx="14" fill="var(--slate-card)" stroke="var(--brand-primary-medium)" strokeWidth="2" />
      {variant === "domain" ? (
        <>
          <rect x="46" y="48" width="32" height="10" rx="5" fill="var(--brand-primary-medium)" />
          <rect x="46" y="65" width="68" height="7" rx="3.5" fill="var(--slate-border)" />
          <rect x="46" y="77" width="46" height="7" rx="3.5" fill="var(--slate-border)" />
        </>
      ) : variant === "table" ? (
        <>
          <rect x="44" y="45" width="72" height="10" rx="4" fill="var(--brand-secondary-medium)" />
          <rect x="44" y="61" width="32" height="8" rx="4" fill="var(--slate-border)" />
          <rect x="82" y="61" width="34" height="8" rx="4" fill="var(--slate-border)" />
          <rect x="44" y="74" width="48" height="8" rx="4" fill="var(--slate-border)" />
        </>
      ) : (
        <>
          <circle cx="75" cy="60" r="12" stroke="var(--brand-primary)" strokeWidth="3" />
          <path d="M84 69L94 79" stroke="var(--brand-primary)" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}
