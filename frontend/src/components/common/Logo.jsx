import { Link } from 'react-router-dom';
import { BRAND } from '../../config/brand.js';

export default function Logo({ className = '', onClick }) {
  return (
    <Link
      to="/"
      onClick={onClick}
      aria-label={`${BRAND.name} — home`}
      className={`inline-flex items-baseline gap-1.5 ${className}`}
    >
      <span className="font-display text-[19px] font-bold uppercase tracking-[0.3em] text-current sm:text-[21px]">
        {BRAND.name}
      </span>
      <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
    </Link>
  );
}
