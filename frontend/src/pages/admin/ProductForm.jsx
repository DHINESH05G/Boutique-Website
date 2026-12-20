import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  ExternalLink,
  ImagePlus,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { SectionLoader, InlineSpinner } from '../../components/common/Spinner.jsx';
import {
  Badge,
  Card,
  CardTitle,
  ErrorPanel,
  FormError,
  FormField,
  PageHeader,
  Toggle,
} from '../../components/admin/AdminUI.jsx';
import { fieldErrorsFrom } from '../../utils/admin.js';
import { formatPrice } from '../../utils/format.js';

const MAX_IMAGES = 10;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

let variantSeq = 0;
const blankVariant = () => ({
  key: `new-${(variantSeq += 1)}`,
  id: undefined,
  size: '',
  color: '',
  colorHex: '',
  sku: '',
  price: '',
  stock: '0',
  lowStockThreshold: '3',
  isActive: true,
});

const emptyForm = () => ({
  name: '',
  slug: '',
  categoryId: '',
  shortDescription: '',
  description: '',
  fabric: '',
  careInstructions: '',
  price: '',
  compareAtPrice: '',
  isActive: true,
  isFeatured: false,
  images: [],
  variants: [blankVariant()],
});

function hydrateProduct(p) {
  return {
    name: p.name || '',
    slug: p.slug || '',
    categoryId: p.category_id ? String(p.category_id) : '',
    shortDescription: p.short_description || '',
    description: p.description || '',
    fabric: p.fabric || '',
    careInstructions: p.care_instructions || '',
    price: p.price != null ? String(p.price) : '',
    compareAtPrice: p.compare_at_price != null ? String(p.compare_at_price) : '',
    isActive: !!p.is_active,
    isFeatured: !!p.is_featured,
    images: (p.images || []).map((img) => ({ url: img.url, altText: img.alt_text || '' })),
    variants: (p.variants || []).map((v) => ({
      key: `v-${v.id}`,
      id: v.id,
      size: v.size,
      color: v.color,
      colorHex: v.color_hex || '',
      sku: v.sku || '',
      price: v.price != null ? String(v.price) : '',
      stock: String(v.stock ?? 0),
      lowStockThreshold: String(v.low_stock_threshold ?? 3),
      isActive: !!v.is_active,
    })),
  };
}

function validateForm(form) {
  const errors = {};
  if (form.name.trim().length < 2) errors.name = 'Enter a product name (at least 2 characters).';
  if (!form.categoryId) errors.categoryId = 'Choose a subcategory for this product.';

  const price = Number(form.price);
  if (form.price === '' || Number.isNaN(price) || price <= 0) errors.price = 'Enter a selling price greater than 0.';
  if (form.compareAtPrice !== '') {
    const compare = Number(form.compareAtPrice);
    if (Number.isNaN(compare) || compare <= 0) errors.compareAtPrice = 'Enter a valid amount or leave it blank.';
    else if (!errors.price && compare <= price) errors.compareAtPrice = 'Compare-at price must be higher than the selling price.';
  }

  if (form.slug.trim() && !SLUG_RE.test(form.slug.trim())) {
    errors.slug = 'Use lowercase letters, numbers and hyphens only (e.g. linen-wrap-dress).';
  }
  if (form.images.length > MAX_IMAGES) errors.images = `You can add up to ${MAX_IMAGES} images.`;
  if (form.variants.length === 0) errors.variants = 'Add at least one size and colour variant.';

  const combos = new Set();
  form.variants.forEach((v, i) => {
    const size = v.size.trim();
    const color = v.color.trim();
    if (!size) errors[`variants.${i}.size`] = 'Size is required.';
    if (!color) errors[`variants.${i}.color`] = 'Colour is required.';
    if (size && color) {
      const combo = `${size.toLowerCase()}|${color.toLowerCase()}`;
      if (combos.has(combo)) errors[`variants.${i}.size`] = `Size ${size} in ${color} is listed twice.`;
      combos.add(combo);
    }
    if (v.colorHex.trim() && !HEX_RE.test(v.colorHex.trim())) {
      errors[`variants.${i}.colorHex`] = 'Use a hex colour like #C9A227.';
    }
    if (v.price !== '' && (Number.isNaN(Number(v.price)) || Number(v.price) <= 0)) {
      errors[`variants.${i}.price`] = 'Enter an amount above 0 or leave blank.';
    }
    if (v.stock === '' || !Number.isInteger(Number(v.stock)) || Number(v.stock) < 0) {
      errors[`variants.${i}.stock`] = 'Whole number, 0 or more.';
    }
    if (v.lowStockThreshold === '' || !Number.isInteger(Number(v.lowStockThreshold)) || Number(v.lowStockThreshold) < 0) {
      errors[`variants.${i}.lowStockThreshold`] = 'Whole number, 0 or more.';
    }
  });

  return errors;
}

export default function ProductForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useToast();
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [catError, setCatError] = useState(null);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  /* ------------------------------------------------------------ load data */
  useEffect(() => {
    let active = true;
    adminService
      .listCategories()
      .then((res) => {
        if (active) setCategories(res.categories || []);
      })
      .catch((err) => {
        if (active) setCatError(err.message || 'Could not load categories.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setErrors({});
    setFormError(null);
    if (!isEdit) {
      setForm(emptyForm());
      setLoadError(null);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    setLoadError(null);
    adminService
      .getProduct(id)
      .then((product) => {
        if (active) setForm(hydrateProduct(product));
      })
      .catch((err) => {
        if (active) setLoadError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isEdit, reloadKey]);

  const leafGroups = useMemo(
    () =>
      categories
        .map((root) => ({
          root,
          leaves: (root.children || []).filter((child) => child.parent_id),
        }))
        .filter((group) => group.leaves.length > 0),
    [categories],
  );

  /* --------------------------------------------------------------- helpers */
  const clearError = (key) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    clearError(field);
    if (formError) setFormError(null);
  };

  const updateVariant = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v, i) => (i === index ? { ...v, [field]: value } : v)),
    }));
    setErrors((prev) => {
      const prefix = `variants.${index}.`;
      const keys = Object.keys(prev).filter((k) => k.startsWith(prefix) || k === 'variants');
      if (!keys.length) return prev;
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
  };

  const addVariant = () => {
    setForm((prev) => ({ ...prev, variants: [...prev.variants, blankVariant()] }));
    clearError('variants');
  };

  const removeVariant = (index) => {
    if (form.variants.length <= 1) {
      toast.error('A product needs at least one variant.');
      return;
    }
    setForm((prev) => ({ ...prev, variants: prev.variants.filter((_, i) => i !== index) }));
    setErrors({});
  };

  const updateImage = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.map((img, i) => (i === index ? { ...img, [field]: value } : img)),
    }));
  };

  const removeImage = (index) => {
    setForm((prev) => ({ ...prev, images: prev.images.filter((_, i) => i !== index) }));
  };

  const moveImage = (index, direction) => {
    setForm((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.images.length) return prev;
      const images = [...prev.images];
      [images[index], images[target]] = [images[target], images[index]];
      return { ...prev, images };
    });
  };

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (form.images.length + files.length > MAX_IMAGES) {
      toast.error(`You can add up to ${MAX_IMAGES} images per product.`);
      return;
    }
    const tooBig = files.find((f) => f.size > MAX_FILE_BYTES);
    if (tooBig) {
      toast.error(`“${tooBig.name}” is larger than 5 MB. Please choose a smaller image.`);
      return;
    }
    setUploading(true);
    try {
      const uploaded = [];
      for (let i = 0; i < files.length; i += 8) {
        // The API accepts up to 8 files per request.
        const batch = await adminService.uploadImages(files.slice(i, i + 8));
        uploaded.push(...batch);
      }
      setForm((prev) => ({
        ...prev,
        images: [...prev.images, ...uploaded.map((u) => ({ url: u.url, altText: '' }))].slice(0, MAX_IMAGES),
      }));
      clearError('images');
      toast.success(`${uploaded.length} image${uploaded.length === 1 ? '' : 's'} uploaded.`);
    } catch (err) {
      toast.error(err.message || 'Could not upload the images. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  /* ---------------------------------------------------------------- submit */
  const handleSubmit = async (e) => {
    e?.preventDefault();
    setFormError(null);
    const clientErrors = validateForm(form);
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors);
      toast.error(Object.values(clientErrors)[0]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      categoryId: Number(form.categoryId),
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim(),
      fabric: form.fabric.trim(),
      careInstructions: form.careInstructions.trim(),
      price: Number(form.price),
      compareAtPrice: form.compareAtPrice === '' ? null : Number(form.compareAtPrice),
      isActive: form.isActive,
      isFeatured: form.isFeatured,
      images: form.images.map((img) => ({ url: img.url, altText: img.altText.trim() })),
      variants: form.variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        size: v.size.trim(),
        color: v.color.trim(),
        colorHex: v.colorHex.trim(),
        sku: v.sku.trim(),
        price: v.price === '' ? null : Number(v.price),
        stock: Number(v.stock),
        lowStockThreshold: Number(v.lowStockThreshold),
        isActive: v.isActive,
      })),
    };

    setSaving(true);
    try {
      const res = isEdit
        ? await adminService.updateProduct(id, payload)
        : await adminService.createProduct(payload);
      const saved = res.data.product;
      toast.success(res.message || (isEdit ? 'Product updated.' : 'Product created.'));
      setErrors({});
      if (isEdit) {
        setForm(hydrateProduct(saved));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate(`/admin/products/${saved.id}/edit`, { replace: true });
      }
    } catch (err) {
      const fe = fieldErrorsFrom(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? null : err.message || 'Could not save the product.');
      toast.error(err.message || 'Could not save the product.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------------------------------------------- render */
  const backLink = (
    <Link
      to="/admin/products"
      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-ink"
    >
      <ArrowLeft size={15} aria-hidden="true" /> All products
    </Link>
  );

  if (loading) {
    return (
      <>
        {backLink}
        <SectionLoader label="Loading product…" minHeight="min-h-[40vh]" />
      </>
    );
  }

  if (loadError) {
    return (
      <>
        {backLink}
        <div className="mt-5">
          <ErrorPanel
            message={loadError.message || 'Could not load this product.'}
            onRetry={loadError.status === 404 || loadError.status === 403 ? null : () => setReloadKey((k) => k + 1)}
          />
          <div className="mt-4 text-center">
            <Link to="/admin/products" className="btn-outline btn-md">
              Back to products
            </Link>
          </div>
        </div>
      </>
    );
  }

  const errorList = [...new Set(Object.values(errors))];
  const priceNum = Number(form.price);
  const compareNum = Number(form.compareAtPrice);
  const savingPct =
    form.compareAtPrice !== '' && priceNum > 0 && compareNum > priceNum
      ? Math.round(((compareNum - priceNum) / compareNum) * 100)
      : null;
  const totalStock = form.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
  const hasErrors = errorList.length > 0 || !!formError;

  return (
    <form onSubmit={handleSubmit} noValidate>
      {backLink}

      <div className="mt-4">
        <PageHeader
          eyebrow={isEdit ? 'Edit product' : 'New product'}
          title={isEdit ? form.name.trim() || 'Edit product' : 'Add a new product'}
          description={
            isEdit
              ? 'Update details, photos, pricing and variants. Changes go live as soon as you save.'
              : 'Fill in the basics, upload photos and add at least one size/colour variant.'
          }
          actions={
            isEdit && form.slug ? (
              <a
                href={`/product/${form.slug}`}
                target="_blank"
                rel="noreferrer"
                className="btn-outline btn-md"
              >
                <ExternalLink size={15} aria-hidden="true" /> View in store
              </a>
            ) : null
          }
        />
      </div>

      {(hasErrors || Object.keys(errors).length > 0) && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-danger/20 bg-danger/6 px-4 py-3 text-[13px] leading-relaxed text-danger"
        >
          <p className="font-semibold">Please fix the following before saving:</p>
          {errorList.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {errorList.slice(0, 8).map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          {formError && <p className="mt-1">{formError}</p>}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Basics */}
        <Card className="p-5 sm:p-6 xl:col-span-2">
          <CardTitle title="Product details" subtitle="What the product is and how it is described in the store." />
          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Product name" htmlFor="pf-name" error={errors.name} required>
                <input
                  id="pf-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="e.g. Linen Wrap Dress"
                  maxLength={160}
                  autoComplete="off"
                  className="input"
                />
              </FormField>
              <FormField
                label="Category"
                htmlFor="pf-category"
                error={errors.categoryId || catError}
                hint="Pick the subcategory shoppers browse under."
                required
              >
                <select
                  id="pf-category"
                  value={form.categoryId}
                  onChange={(e) => setField('categoryId', e.target.value)}
                  className="input"
                >
                  <option value="">Select a subcategory…</option>
                  {leafGroups.map(({ root, leaves }) => (
                    <optgroup key={root.id} label={root.name}>
                      {leaves.map((leaf) => (
                        <option key={leaf.id} value={leaf.id}>
                          {leaf.name}
                          {leaf.is_active ? '' : ' (inactive)'}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="URL slug"
                htmlFor="pf-slug"
                error={errors.slug}
                hint={isEdit ? 'Keep it stable so shared links keep working.' : 'Leave blank to generate it from the product name.'}
              >
                <input
                  id="pf-slug"
                  type="text"
                  value={form.slug}
                  onChange={(e) => setField('slug', e.target.value.toLowerCase())}
                  placeholder="auto-generated-from-name"
                  maxLength={180}
                  autoComplete="off"
                  className="input font-mono text-[13px]"
                />
              </FormField>
              <FormField label="Fabric" htmlFor="pf-fabric" hint="Shown on the product page.">
                <input
                  id="pf-fabric"
                  type="text"
                  value={form.fabric}
                  onChange={(e) => setField('fabric', e.target.value)}
                  placeholder="e.g. 100% Handwoven Chanderi silk"
                  maxLength={160}
                  className="input"
                />
              </FormField>
            </div>

            <FormField
              label="Short description"
              htmlFor="pf-short"
              hint={`${form.shortDescription.length}/300 characters · shown on product cards and in search.`}
            >
              <textarea
                id="pf-short"
                rows={2}
                value={form.shortDescription}
                onChange={(e) => setField('shortDescription', e.target.value)}
                placeholder="One or two lines that capture the piece."
                maxLength={300}
                className="input h-auto py-2.5 leading-relaxed"
              />
            </FormField>

            <FormField label="Full description" htmlFor="pf-desc" hint="Shown on the product page. Leave a blank line between paragraphs.">
              <textarea
                id="pf-desc"
                rows={5}
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
                placeholder="Describe the fit, feel and styling ideas…"
                maxLength={10000}
                className="input h-auto py-2.5 leading-relaxed"
              />
            </FormField>

            <FormField label="Care instructions" htmlFor="pf-care">
              <input
                id="pf-care"
                type="text"
                value={form.careInstructions}
                onChange={(e) => setField('careInstructions', e.target.value)}
                placeholder="e.g. Dry clean only. Cool iron on reverse."
                maxLength={300}
                className="input"
              />
            </FormField>
          </div>
        </Card>

        {/* Pricing + visibility */}
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <CardTitle title="Pricing" subtitle="All amounts in Indian rupees (₹)." />
            <div className="mt-5 space-y-4">
              <FormField label="Selling price" htmlFor="pf-price" error={errors.price} required>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">₹</span>
                  <input
                    id="pf-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="1"
                    value={form.price}
                    onChange={(e) => setField('price', e.target.value)}
                    placeholder="0"
                    className="input pl-7 tabular-nums"
                  />
                </div>
              </FormField>
              <FormField
                label="Compare-at price (MRP)"
                htmlFor="pf-compare"
                error={errors.compareAtPrice}
                hint={
                  savingPct
                    ? `Shown struck-through · customers save ${savingPct}%.`
                    : 'Optional. Shown struck-through next to the price when higher.'
                }
              >
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">₹</span>
                  <input
                    id="pf-compare"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="1"
                    value={form.compareAtPrice}
                    onChange={(e) => setField('compareAtPrice', e.target.value)}
                    placeholder="Optional"
                    className="input pl-7 tabular-nums"
                  />
                </div>
              </FormField>
              {priceNum > 0 && (
                <p className="rounded-lg bg-paper-dark/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
                  Shoppers pay <span className="font-semibold text-ink">{formatPrice(priceNum)}</span>. Variants without their
                  own price use this selling price.
                </p>
              )}
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <CardTitle title="Visibility" />
            <div className="mt-4 space-y-4">
              <Toggle
                id="pf-active"
                checked={form.isActive}
                onChange={(value) => setField('isActive', value)}
                label="Active in the store"
                description="Inactive products are hidden from shoppers but kept in your catalogue."
              />
              <div className="h-px bg-line" />
              <Toggle
                id="pf-featured"
                checked={form.isFeatured}
                onChange={(value) => setField('isFeatured', value)}
                label="Featured product"
                description="Featured pieces get priority placement on the homepage."
              />
            </div>
          </Card>
        </div>

        {/* Images */}
        <Card className="p-5 sm:p-6 xl:col-span-2">
          <CardTitle
            title="Photos"
            subtitle="The first image is used on product cards. Drag-free ordering: use the arrows to rearrange."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={cameraInputRef}
                  id="pf-image-camera"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  capture="environment"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={handleFiles}
                  disabled={uploading}
                  aria-label="Take a product photo with your camera"
                />
                <input
                  ref={fileInputRef}
                  id="pf-image-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  multiple
                  className="sr-only"
                  onChange={handleFiles}
                  disabled={uploading}
                />
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={uploading || form.images.length >= MAX_IMAGES}
                  className="btn-outline btn-sm"
                >
                  {uploading ? <InlineSpinner className="h-3.5 w-3.5" /> : <Camera size={15} aria-hidden="true" />}
                  {uploading ? 'Uploading…' : 'Take photo'}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || form.images.length >= MAX_IMAGES}
                  className="btn-outline btn-sm"
                >
                  {uploading ? <InlineSpinner className="h-3.5 w-3.5" /> : <ImagePlus size={15} aria-hidden="true" />}
                  {uploading ? 'Uploading…' : 'Upload images'}
                </button>
              </div>
            }
          />
          {errors.images && (
            <p role="alert" className="mt-3 text-[12.5px] font-medium text-danger">
              {errors.images}
            </p>
          )}

          {form.images.length === 0 ? (
            <div className="mt-5 flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-line-dark bg-paper-dark/40 px-6 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink-soft shadow-sm">
                {uploading ? <InlineSpinner className="h-5 w-5" /> : <ImagePlus size={20} strokeWidth={1.6} aria-hidden="true" />}
              </span>
              <span className="mt-3 text-sm font-medium text-ink">
                {uploading ? 'Uploading images…' : 'Add product photos'}
              </span>
              <span className="mt-1 text-[12.5px] text-muted">
                JPG, PNG, WebP, AVIF or GIF · up to 5 MB each · max {MAX_IMAGES} images
              </span>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={uploading}
                  className="btn-outline btn-sm"
                >
                  {uploading ? <InlineSpinner className="h-3.5 w-3.5" /> : <Camera size={15} aria-hidden="true" />}
                  Take photo
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="btn-outline btn-sm"
                >
                  <ImagePlus size={15} aria-hidden="true" /> Choose files
                </button>
              </div>
              <span className="mt-2.5 text-[11.5px] text-muted">
                On a phone, “Take photo” opens the camera.
              </span>
            </div>
          ) : (
            <>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {form.images.map((img, index) => (
                  <li key={`${img.url}-${index}`} className="flex gap-3 rounded-xl border border-line p-3">
                    <div className="relative shrink-0">
                      <span className="block h-24 w-19 overflow-hidden rounded-lg bg-sand">
                        <img src={img.url} alt={img.altText || ''} className="h-full w-full object-cover" />
                      </span>
                      {index === 0 && (
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-paper">
                          Main
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <label htmlFor={`pf-img-alt-${index}`} className="label mb-1 text-[10px]">
                        Alt text
                      </label>
                      <input
                        id={`pf-img-alt-${index}`}
                        type="text"
                        value={img.altText}
                        onChange={(e) => updateImage(index, 'altText', e.target.value)}
                        placeholder="Describe the photo"
                        maxLength={160}
                        className="input h-9 px-3 text-[13px]"
                      />
                      <div className="mt-2 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(index, -1)}
                          disabled={index === 0}
                          className="icon-btn h-8 w-8 disabled:pointer-events-none disabled:opacity-30"
                          aria-label={`Move image ${index + 1} up`}
                          title="Move earlier"
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(index, 1)}
                          disabled={index === form.images.length - 1}
                          className="icon-btn h-8 w-8 disabled:pointer-events-none disabled:opacity-30"
                          aria-label={`Move image ${index + 1} down`}
                          title="Move later"
                        >
                          <ArrowDown size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(index)}
                          className="icon-btn ml-auto h-8 w-8 hover:bg-danger/8 hover:text-danger"
                          aria-label={`Remove image ${index + 1}`}
                          title="Remove image"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12px] text-muted">
                {form.images.length} of {MAX_IMAGES} images · up to 5 MB each (JPG, PNG, WebP, AVIF, GIF)
              </p>
            </>
          )}
        </Card>

        {/* Variants */}
        <Card className="p-5 sm:p-6 xl:col-span-3">
          <CardTitle
            title="Sizes, colours & stock"
            subtitle="Each combination is a variant with its own SKU, stock level and optional price. Shoppers choose from active variants."
            action={
              <button type="button" onClick={addVariant} className="btn-outline btn-sm">
                <Plus size={15} aria-hidden="true" /> Add variant
              </button>
            }
          />
          {(errors.variants || form.variants.length === 0) && (
            <p role="alert" className="mt-3 text-[12.5px] font-medium text-danger">
              {errors.variants || 'Add at least one size and colour variant.'}
            </p>
          )}

          <div className="mt-5 space-y-3">
            {form.variants.map((v, index) => {
              const fieldErr = (field) => errors[`variants.${index}.${field}`] || null;
              return (
                <div key={v.key} className={`rounded-xl border p-4 ${v.id && !v.isActive ? 'border-line bg-paper-dark/40' : 'border-line bg-white'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-paper-dark text-[11px] font-semibold text-ink-soft">
                        {index + 1}
                      </span>
                      <p className="text-[13px] font-medium text-ink">
                        {v.size.trim() || 'New variant'}
                        {v.color.trim() ? ` · ${v.color.trim()}` : ''}
                      </p>
                      {v.id && !v.isActive && <Badge tone="neutral">Inactive</Badge>}
                      {v.id && (
                        <span className="text-[11.5px] text-muted" title="Variant ID">
                          {v.id ? `#${v.id}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-2">
                        <Toggle
                          id={`pf-variant-active-${v.key}`}
                          checked={v.isActive}
                          onChange={(value) => updateVariant(index, 'isActive', value)}
                        />
                        <label htmlFor={`pf-variant-active-${v.key}`} className="cursor-pointer select-none text-[12px] font-medium text-ink-soft">
                          Active
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeVariant(index)}
                        className="icon-btn h-8 w-8 hover:bg-danger/8 hover:text-danger"
                        aria-label={`Remove variant ${index + 1}`}
                        title="Remove variant"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-12">
                    <FormField label="Size" htmlFor={`pf-v-${v.key}-size`} error={fieldErr('size')} required className="lg:col-span-2">
                      <input
                        id={`pf-v-${v.key}-size`}
                        type="text"
                        value={v.size}
                        onChange={(e) => updateVariant(index, 'size', e.target.value)}
                        placeholder="S, M, 2-3Y…"
                        maxLength={20}
                        className="input h-10"
                      />
                    </FormField>
                    <FormField label="Colour" htmlFor={`pf-v-${v.key}-color`} error={fieldErr('color')} required className="lg:col-span-3">
                      <input
                        id={`pf-v-${v.key}-color`}
                        type="text"
                        value={v.color}
                        onChange={(e) => updateVariant(index, 'color', e.target.value)}
                        placeholder="Sage, Ivory…"
                        maxLength={40}
                        className="input h-10"
                      />
                    </FormField>
                    <FormField label="Swatch (hex)" htmlFor={`pf-v-${v.key}-hex`} error={fieldErr('colorHex')} className="lg:col-span-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          aria-label="Pick colour swatch"
                          value={HEX_RE.test(v.colorHex) ? v.colorHex : '#131210'}
                          onChange={(e) => updateVariant(index, 'colorHex', e.target.value.toUpperCase())}
                          className="h-10 w-10 shrink-0 cursor-pointer rounded-md border border-line-dark bg-white p-1"
                        />
                        <input
                          id={`pf-v-${v.key}-hex`}
                          type="text"
                          value={v.colorHex}
                          onChange={(e) => updateVariant(index, 'colorHex', e.target.value)}
                          placeholder="#C9A227"
                          maxLength={7}
                          className="input h-10 font-mono text-[12.5px]"
                        />
                      </div>
                    </FormField>
                    <FormField
                      label="SKU"
                      htmlFor={`pf-v-${v.key}-sku`}
                      error={fieldErr('sku')}
                      hint={v.id ? 'Leave as is.' : 'Blank = auto'}
                      className="col-span-2 lg:col-span-4"
                    >
                      <input
                        id={`pf-v-${v.key}-sku`}
                        type="text"
                        value={v.sku}
                        onChange={(e) => updateVariant(index, 'sku', e.target.value.toUpperCase())}
                        placeholder="Auto-generated"
                        maxLength={64}
                        className="input h-10 font-mono text-[12.5px]"
                      />
                    </FormField>

                    <FormField
                      label="Price override"
                      htmlFor={`pf-v-${v.key}-price`}
                      error={fieldErr('price')}
                      className="lg:col-span-4"
                    >
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">₹</span>
                        <input
                          id={`pf-v-${v.key}-price`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="1"
                          value={v.price}
                          onChange={(e) => updateVariant(index, 'price', e.target.value)}
                          placeholder={form.price ? `Default ${formatPrice(Number(form.price))}` : 'Uses selling price'}
                          className="input h-10 pl-6 tabular-nums"
                        />
                      </div>
                    </FormField>
                    <FormField label="Stock" htmlFor={`pf-v-${v.key}-stock`} error={fieldErr('stock')} required className="lg:col-span-4">
                      <input
                        id={`pf-v-${v.key}-stock`}
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        value={v.stock}
                        onChange={(e) => updateVariant(index, 'stock', e.target.value)}
                        placeholder="0"
                        className="input h-10 tabular-nums"
                      />
                    </FormField>
                    <FormField
                      label="Low-stock alert at"
                      htmlFor={`pf-v-${v.key}-threshold`}
                      error={fieldErr('lowStockThreshold')}
                      className="lg:col-span-4"
                    >
                      <input
                        id={`pf-v-${v.key}-threshold`}
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        value={v.lowStockThreshold}
                        onChange={(e) => updateVariant(index, 'lowStockThreshold', e.target.value)}
                        placeholder="3"
                        className="input h-10 tabular-nums"
                      />
                    </FormField>
                  </div>
                  {v.id && !v.isActive && (
                    <p className="mt-2 text-[12px] leading-relaxed text-muted">
                      This variant is inactive and hidden from the store (for example, it was ordered before and is kept on
                      file). Toggle it back on if you want to sell it again.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Sticky save bar */}
      <div className="sticky bottom-0 z-20 mt-6 -mx-4 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12.5px] text-muted">
            {isEdit ? 'Editing product' : 'New product'} · {form.variants.length} variant{form.variants.length === 1 ? '' : 's'} ·{' '}
            {form.images.length} image{form.images.length === 1 ? '' : 's'} · {totalStock} unit{totalStock === 1 ? '' : 's'} in stock
          </p>
          <div className="flex items-center gap-2">
            <Link to="/admin/products" className="btn-ghost btn-md">
              Cancel
            </Link>
            <button type="submit" disabled={saving || uploading} className="btn-primary btn-md">
              {saving ? (
                <>
                  <InlineSpinner className="h-4 w-4" /> Saving…
                </>
              ) : (
                <>
                  <Save size={16} aria-hidden="true" /> {isEdit ? 'Save changes' : 'Create product'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
