import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Star } from 'lucide-react';
import RatingStars from '../common/RatingStars.jsx';
import { catalogService } from '../../services/catalog.service.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDate } from '../../utils/format.js';

const RATING_LABELS = {
  1: 'Not for me',
  2: 'Could be better',
  3: 'Decent',
  4: 'Lovely',
  5: 'Loved it',
};

function PublishedReview({ review }) {
  return (
    <div className="mt-8 rounded-2xl border border-line bg-paper p-6 sm:p-7">
      <p className="eyebrow">Your review</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <RatingStars value={review.rating} size={15} />
        {review.created_at && (
          <time className="text-[12px] text-muted" dateTime={review.created_at}>
            {formatDate(review.created_at)}
          </time>
        )}
      </div>
      {review.title && (
        <h3 className="mt-3 font-display text-[17px] font-semibold text-ink">{review.title}</h3>
      )}
      {review.comment && (
        <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-ink-soft/85">{review.comment}</p>
      )}
      <p className="mt-4 text-[12.5px] text-muted">
        Thank you for sharing your thoughts — your review is live on this page.
      </p>
    </div>
  );
}

/**
 * Review area for the product detail page.
 * Guests are invited to log in; signed-in customers who received the piece can
 * leave one review; everyone else sees a short note or nothing.
 */
export default function ReviewComposer({ product, onPublished }) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const toast = useToast();

  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [published, setPublished] = useState(null);

  const viewer = product.viewer || null;

  /* ---------- guests ---------- */
  if (!isAuthenticated) {
    return (
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper px-5 py-4">
        <p className="text-sm text-ink-soft">
          Bought this piece?{' '}
          <Link
            to="/login"
            state={{ from: location.pathname }}
            className="font-medium text-ink underline underline-offset-4 transition hover:text-clay-dark"
          >
            Log in
          </Link>{' '}
          to share a review.
        </p>
      </div>
    );
  }

  /* ---------- staff / owner never see the review form ---------- */
  if (user?.role !== 'customer') return null;

  /* ---------- already reviewed ---------- */
  const myReview = viewer?.has_reviewed ? viewer.review : published;
  if (myReview) return <PublishedReview review={myReview} />;

  /* ---------- signed in but not a verified buyer (yet) ---------- */
  if (!viewer?.can_review) {
    return (
      <div className="mt-8 rounded-xl border border-line bg-paper px-5 py-4">
        <p className="text-sm leading-relaxed text-muted">
          Reviews are open to customers who’ve received this piece. Once an order with this piece is
          marked delivered, you’ll be able to share your thoughts here.
        </p>
      </div>
    );
  }

  /* ---------- review form ---------- */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (rating < 1) {
      setError('Please choose a star rating before publishing.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await catalogService.createReview(product.slug, {
        rating,
        title: title.trim(),
        comment: comment.trim(),
      });
      const review = res?.data?.review || { rating, title: title.trim() || null, comment: comment.trim() || null };
      setPublished(review);
      toast.success('Thank you! Your review has been published.');
      onPublished?.();
    } catch (err) {
      setError(err?.message || 'Could not publish your review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const shown = hover || rating;

  return (
    <form onSubmit={handleSubmit} className="mt-8 rounded-2xl border border-line bg-paper p-6 sm:p-7" noValidate>
      <h3 className="font-display text-xl font-semibold tracking-tight text-ink">Share your thoughts</h3>
      <p className="mt-1 text-[13.5px] text-muted">
        You’ve received this piece — we’d love to hear how you like it.
      </p>

      <div className="mt-5">
        <span id="review-rating-label" className="label">
          Your rating
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5" role="radiogroup" aria-labelledby="review-rating-label">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}`}
                onClick={() => {
                  setRating(n);
                  if (error) setError('');
                }}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                onFocus={() => setHover(n)}
                onBlur={() => setHover(0)}
                className="rounded-md p-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <Star
                  size={25}
                  strokeWidth={1.5}
                  className={n <= shown ? 'fill-ink text-ink' : 'fill-transparent text-line-dark'}
                />
              </button>
            ))}
          </div>
          {rating > 0 && (
            <span className="ml-1 text-[13px] font-medium text-ink-soft" aria-live="polite">
              {RATING_LABELS[rating]}
            </span>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="review-title" className="label">
            Title <span className="normal-case tracking-normal text-muted">(optional)</span>
          </label>
          <input
            id="review-title"
            type="text"
            value={title}
            maxLength={120}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            placeholder="Sum it up in a few words"
            className="input"
          />
        </div>
        <div>
          <label htmlFor="review-comment" className="label">
            Your review <span className="normal-case tracking-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="review-comment"
            value={comment}
            maxLength={1000}
            rows={3}
            onChange={(e) => {
              setComment(e.target.value);
              if (error) setError('');
            }}
            placeholder="How is the fit, fabric and feel?"
            className="input h-auto min-h-[110px] resize-y py-2.5 leading-relaxed"
          />
          <p className="mt-1 text-right text-[11.5px] text-muted">{comment.length}/1000</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-danger/8 px-3.5 py-2.5 text-[13.5px] font-medium text-danger">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="submit" disabled={submitting} className="btn-primary btn-md">
          {submitting ? 'Publishing…' : 'Publish review'}
        </button>
        <p className="text-[12.5px] text-muted">One review per piece, visible to all shoppers.</p>
      </div>
    </form>
  );
}
