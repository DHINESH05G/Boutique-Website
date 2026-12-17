import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="container-x flex flex-col items-center justify-center py-24 text-center lg:py-32">
      <p className="font-display text-[88px] font-semibold leading-none tracking-[-0.05em] text-ink sm:text-[120px]">
        404
      </p>
      <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        This page has wandered off.
      </h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
        The page you’re looking for doesn’t exist or has been moved. Let’s get you back to something beautiful.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn-primary btn-lg">
          Back to home <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link to="/search" className="btn-outline btn-lg">
          Browse all pieces
        </Link>
      </div>
    </div>
  );
}
