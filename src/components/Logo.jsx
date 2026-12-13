import { Link } from 'react-router-dom'

export default function Logo({ compact = false }) {
  return (
    <Link to="/" className={`brand${compact ? ' brand--compact' : ''}`} aria-label="Yobu — accueil">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 44 44" role="presentation">
          <rect width="44" height="44" rx="12" fill="currentColor" />
          <path
            d="M11 31V14.5l11 9.4 11-9.4V31"
            fill="none"
            stroke="#fff"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="brand-name">
        YO<span>BU</span>
      </span>
    </Link>
  )
}
