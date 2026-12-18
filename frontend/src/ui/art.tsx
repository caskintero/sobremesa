export function ProductArt({ sku, decorative = false }: { sku: string; decorative?: boolean }) {
  const props = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': sku === 'nube' ? 'Lámpara' : sku === 'paramo' ? 'Manta' : sku === 'andes' ? 'Set de café' : 'Producto' }
  if (sku === 'nube') {
    return (
      <svg className="art" viewBox="0 0 320 200" {...props}>
        <rect width="320" height="200" fill="#fafafa" />
        <ellipse cx="160" cy="78" rx="70" ry="28" fill="#f7fafc" stroke="#1c2430" strokeWidth="1.5" />
        <path d="M100 78 L130 150 L190 150 L220 78" fill="#f6d7c8" stroke="#1c2430" strokeWidth="1.5" />
        <rect x="148" y="150" width="24" height="18" rx="2" fill="#1c2430" />
        <rect x="120" y="166" width="80" height="8" rx="4" fill="#e07a5f" />
      </svg>
    )
  }
  if (sku === 'paramo') {
    return (
      <svg className="art" viewBox="0 0 320 200" {...props}>
        <rect width="320" height="200" fill="#fafafa" />
        <path d="M48 48 H250 L230 150 H36 Z" fill="#1c2430" />
        <path d="M70 48 H272 L252 150 H58 Z" fill="#e07a5f" />
        <path d="M92 62 H250 L236 136 H84 Z" fill="#f4f8fb" />
      </svg>
    )
  }
  if (sku === 'andes') {
    return (
      <svg className="art" viewBox="0 0 320 200" {...props}>
        <rect width="320" height="200" fill="#fafafa" />
        <rect x="70" y="120" width="180" height="16" rx="8" fill="#1c2430" />
        <path d="M120 70 h40 v50 h-40 z" fill="#f7fafc" stroke="#1c2430" strokeWidth="1.5" />
        <path d="M160 78 h28 a16 16 0 0 1 0 32 h-28" fill="none" stroke="#1c2430" strokeWidth="1.5" />
        <path d="M132 58 q8 -16 8 0" fill="none" stroke="#e07a5f" strokeWidth="1.5" />
      </svg>
    )
  }
  return (
    <svg className="art" viewBox="0 0 320 200" {...props}>
      <rect width="320" height="200" fill="#fafafa" />
      <circle cx="160" cy="100" r="36" fill="#e07a5f" />
    </svg>
  )
}

export function CardMark({ brand }: { brand: 'VISA' | 'MASTERCARD' | null }) {
  if (brand === 'VISA') {
    return (
      <span className="mark mark-visa" aria-label="Visa">
        VISA
      </span>
    )
  }
  if (brand === 'MASTERCARD') {
    return (
      <span className="mark mark-master" aria-label="Mastercard">
        <i />
        <i />
      </span>
    )
  }
  return <span className="mark mark-empty" aria-hidden="true" />
}
