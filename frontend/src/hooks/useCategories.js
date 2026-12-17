import { useEffect, useState } from 'react';
import { catalogService } from '../services/catalog.service.js';

/**
 * Category tree shared across Header, Footer and pages.
 * Cached at module level so the API is called once per page load.
 */
let cache = null;
let inflight = null;

export function primeCategories(categories) {
  cache = categories;
}

async function loadCategories() {
  if (cache) return cache;
  if (!inflight) {
    inflight = catalogService
      .getCategories()
      .then((cats) => {
        cache = cats;
        return cats;
      })
      .catch((err) => {
        inflight = null;
        throw err;
      });
  }
  return inflight;
}

export function useCategories() {
  const [categories, setCategories] = useState(cache || []);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    if (cache) {
      setCategories(cache);
      return undefined;
    }
    loadCategories()
      .then((cats) => {
        if (active) setCategories(cats);
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
  }, []);

  return { categories, error, loading: !categories.length && !error };
}

/** Finds a top-level parent for a slug like 'ethnic' → Women category object. */
export function findParentCategory(categories, slug) {
  for (const top of categories) {
    if (top.slug === slug) return top;
    if (top.children?.some((c) => c.slug === slug)) return top;
  }
  return null;
}
