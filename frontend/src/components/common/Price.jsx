import { formatPrice } from '../../utils/format.js';

const SIZES = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-2xl',
  xl: 'text-3xl',
};

export default function Price({ price, compareAt = null, size = 'md', className = '' }) {
  const hasDiscount = compareAt && Number(compareAt) > Number(price);
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}>
      <span className={`font-semibold tracking-tight text-ink ${SIZES[size] || SIZES.md}`}>
        {formatPrice(price)}
      </span>
      {hasDiscount && (
        <span className={`text-muted line-through ${size === 'xl' ? 'text-lg' : 'text-sm'}`}>
          {formatPrice(compareAt)}
        </span>
      )}
    </span>
  );
}
