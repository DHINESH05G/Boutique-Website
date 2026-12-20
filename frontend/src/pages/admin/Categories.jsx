import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronRight, FolderTree, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import {
  ActiveBadge,
  Badge,
  Card,
  ConfirmDialog,
  ErrorPanel,
  FormError,
  FormField,
  Modal,
  Notice,
  PageHeader,
  Toggle,
} from '../../components/admin/AdminUI.jsx';
import { fieldErrorsFrom } from '../../utils/admin.js';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const emptyForm = () => ({
  name: '',
  slug: '',
  parentId: '',
  description: '',
  imageUrl: '',
  sortOrder: '0',
  isActive: true,
});

function CategoryModal({ open, mode, initial, roots, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = mode === 'edit';
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const cameraInputRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    if (isEdit && initial) {
      setForm({
        name: initial.name || '',
        slug: initial.slug || '',
        parentId: initial.parent_id != null ? String(initial.parent_id) : '',
        description: initial.description || '',
        imageUrl: initial.image_url || '',
        sortOrder: String(initial.sort_order ?? 0),
        isActive: !!initial.is_active,
      });
    } else {
      const parentId = initial?.parentId ? String(initial.parentId) : '';
      setForm({ ...emptyForm(), parentId });
    }
    setErrors({});
    setFormError(null);
    setUploading(false);
  }, [open, isEdit, initial]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const handleImageFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      const msg = 'Choose an image file (JPG, PNG, WebP, AVIF or GIF).';
      setErrors((prev) => ({ ...prev, imageUrl: msg }));
      toast.error(msg);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      const msg = 'This photo is larger than 5 MB. Please choose a smaller image.';
      setErrors((prev) => ({ ...prev, imageUrl: msg }));
      toast.error(msg);
      return;
    }
    setUploading(true);
    setFormError(null);
    try {
      const uploaded = await adminService.uploadCategoryImage(file);
      setField('imageUrl', uploaded.url);
      toast.success('Photo uploaded.');
    } catch (err) {
      const msg = err.message || 'Could not upload the photo. Please try again.';
      setErrors((prev) => ({ ...prev, imageUrl: msg }));
      toast.error(msg, 5500);
    } finally {
      setUploading(false);
    }
  };

  const previewUrl = /^(\/|https?:\/\/)/.test(form.imageUrl.trim()) ? form.imageUrl.trim() : '';

  // Editing a top-level category that has children: it cannot be moved under another category.
  const hasChildren = isEdit && (initial?.children?.length || 0) > 0;
  const parentOptions = roots.filter((r) => !isEdit || r.id !== initial?.id);

  const submit = async (e) => {
    e?.preventDefault();
    if (uploading) return;
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Enter a category name (at least 2 characters).';
    if (form.slug.trim() && !SLUG_RE.test(form.slug.trim())) {
      next.slug = 'Use lowercase letters, numbers and hyphens only (e.g. ethnic-wear).';
    }
    const sortNum = Number(form.sortOrder);
    if (form.sortOrder === '' || !Number.isInteger(sortNum) || sortNum < 0) next.sortOrder = 'Whole number, 0 or more.';
    if (form.imageUrl.trim() && !/^(\/|https?:\/\/)/.test(form.imageUrl.trim())) {
      next.imageUrl = 'Use a path starting with / or a full http(s) URL.';
    }
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      parentId: form.parentId ? Number(form.parentId) : null,
      description: form.description.trim(),
      imageUrl: form.imageUrl.trim(),
      sortOrder: sortNum,
      isActive: form.isActive,
    };

    setSaving(true);
    setErrors({});
    setFormError(null);
    try {
      const res = isEdit
        ? await adminService.updateCategory(initial.id, payload)
        : await adminService.createCategory(payload);
      toast.success(res.message || (isEdit ? 'Category updated.' : 'Category created.'));
      onSaved();
    } catch (err) {
      const fe = fieldErrorsFrom(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setFormError(err.message || 'Could not save the category.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={saving || uploading}
      title={isEdit ? 'Edit category' : 'New category'}
      description={
        isEdit
          ? 'Changes to the name or visibility update the storefront navigation right away.'
          : 'Top-level categories build the main navigation; subcategories group products inside them.'
      }
      footer={
        <>
          <button type="button" className="btn-ghost btn-md" onClick={onClose} disabled={saving || uploading}>
            Cancel
          </button>
          <button type="submit" form="category-form" className="btn-primary btn-md" disabled={saving || uploading}>
            {saving && <InlineSpinner className="h-4 w-4" />}
            {isEdit ? 'Save changes' : 'Create category'}
          </button>
        </>
      }
    >
      <form id="category-form" onSubmit={submit} noValidate className="space-y-4">
        <FormError message={formError} />

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Name" htmlFor="cat-name" error={errors.name} required>
            <input
              id="cat-name"
              type="text"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              placeholder="e.g. Women"
              maxLength={80}
              className="input"
              autoFocus
            />
          </FormField>
          <FormField
            label="Slug"
            htmlFor="cat-slug"
            error={errors.slug}
            hint="Leave blank to generate from the name."
          >
            <input
              id="cat-slug"
              type="text"
              value={form.slug}
              onChange={(e) => setField('slug', e.target.value.toLowerCase())}
              placeholder="auto"
              maxLength={90}
              className="input font-mono text-[13px]"
            />
          </FormField>
        </div>

        <FormField
          label="Parent category"
          htmlFor="cat-parent"
          error={errors.parentId}
          hint={
            hasChildren
              ? 'This category has subcategories, so it stays top-level.'
              : 'Choose “Top-level” to show it in the main navigation.'
          }
        >
          <select
            id="cat-parent"
            value={form.parentId}
            onChange={(e) => setField('parentId', e.target.value)}
            disabled={hasChildren}
            className="input disabled:bg-paper-dark disabled:text-muted"
          >
            <option value="">Top-level category</option>
            {parentOptions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Description" htmlFor="cat-desc" hint="Optional. Shown as an introduction on the collection page.">
          <textarea
            id="cat-desc"
            rows={3}
            value={form.description}
            onChange={(e) => setField('description', e.target.value)}
            maxLength={500}
            placeholder="A short line describing this collection…"
            className="input h-auto py-2.5 leading-relaxed"
          />
        </FormField>

        <div>
          <span className="label">Category photo</span>
          <div className="flex items-start gap-3">
            <span className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-sand text-muted">
              {previewUrl ? (
                <img key={previewUrl} src={previewUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus size={20} strokeWidth={1.5} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <input
                ref={cameraInputRef}
                id="cat-image-camera"
                type="file"
                accept={IMAGE_ACCEPT}
                capture="environment"
                className="sr-only"
                tabIndex={-1}
                onChange={handleImageFile}
                disabled={uploading}
                aria-label="Take a photo with your camera"
              />
              <input
                ref={fileInputRef}
                id="cat-image-file"
                type="file"
                accept={IMAGE_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                onChange={handleImageFile}
                disabled={uploading}
                aria-label="Choose a photo file"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={uploading || saving}
                  className="btn-outline btn-sm"
                >
                  {uploading ? <InlineSpinner className="h-3.5 w-3.5" /> : <Camera size={15} aria-hidden="true" />}
                  {uploading ? 'Uploading…' : 'Take photo'}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || saving}
                  className="btn-outline btn-sm"
                >
                  <ImagePlus size={15} aria-hidden="true" /> Choose file
                </button>
              </div>
              <p className="mt-2 text-[12px] leading-snug text-muted">
                On a phone, “Take photo” opens the camera. JPG, PNG, WebP, AVIF or GIF · up to 5 MB.
              </p>
              {errors.imageUrl && (
                <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-danger">
                  {errors.imageUrl}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Image path or URL"
            htmlFor="cat-image"
            hint="Auto-filled after upload — or paste a path / link."
          >
            <input
              id="cat-image"
              type="text"
              value={form.imageUrl}
              onChange={(e) => setField('imageUrl', e.target.value)}
              placeholder="/images/categories/…"
              maxLength={500}
              className="input text-[13px]"
              disabled={uploading}
            />
          </FormField>
          <FormField label="Sort order" htmlFor="cat-sort" error={errors.sortOrder} hint="Lower numbers appear first.">
            <input
              id="cat-sort"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={form.sortOrder}
              onChange={(e) => setField('sortOrder', e.target.value)}
              className="input tabular-nums"
            />
          </FormField>
        </div>

        <div className="rounded-xl border border-line px-4 py-3.5">
          <Toggle
            id="cat-active"
            checked={form.isActive}
            onChange={(v) => setField('isActive', v)}
            label="Visible in the store"
            description="Inactive categories and their products are hidden from shoppers."
          />
        </div>
      </form>
    </Modal>
  );
}

function CategoryRow({ node, depth = 0, canEdit, onAddChild, onEdit, onDelete, expanded, onToggle }) {
  const hasChildren = (node.children?.length || 0) > 0;
  return (
    <>
      <tr>
        <td>
          <div className="flex items-center gap-2.5" style={{ paddingLeft: depth * 26 }}>
            {depth === 0 && hasChildren ? (
              <button
                type="button"
                onClick={onToggle}
                aria-label={expanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
                aria-expanded={expanded}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted transition hover:bg-paper-dark hover:text-ink"
              >
                {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center" aria-hidden="true">
                {depth > 0 && <span className="h-1.5 w-1.5 rounded-full bg-line-dark" />}
              </span>
            )}
            <span className="block h-11 w-9 shrink-0 overflow-hidden rounded-md bg-sand">
              {node.image_url && <img src={node.image_url} alt="" className="h-full w-full object-cover" />}
            </span>
            <div className="min-w-0">
              <p className="font-medium text-ink">{node.name}</p>
              <p className="mt-0.5 truncate text-[12px] text-muted">/{node.slug}</p>
            </div>
          </div>
        </td>
        <td>
          {depth === 0 ? (
            <Badge tone="indigo">Top-level</Badge>
          ) : (
            <span className="text-[13px] text-muted">{node.parent_name || 'Subcategory'}</span>
          )}
        </td>
        <td className="whitespace-nowrap tabular-nums">
          {node.product_count}
          {node.active_product_count !== node.product_count && (
            <span className="ml-1 text-[12px] text-muted">({node.active_product_count} active)</span>
          )}
        </td>
        <td className="whitespace-nowrap tabular-nums">{node.sort_order}</td>
        <td>
          <ActiveBadge active={node.is_active} activeLabel="Visible" inactiveLabel="Hidden" />
        </td>
        {canEdit && (
          <td>
            <div className="flex items-center justify-end gap-0.5">
              {depth === 0 && (
                <button
                  type="button"
                  onClick={() => onAddChild(node)}
                  className="icon-btn h-9 w-9"
                  title="Add subcategory"
                  aria-label={`Add subcategory under ${node.name}`}
                >
                  <Plus size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(node)}
                className="icon-btn h-9 w-9"
                title="Edit category"
                aria-label={`Edit ${node.name}`}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                onClick={() => onDelete(node)}
                className="icon-btn h-9 w-9 hover:bg-danger/8 hover:text-danger"
                title="Delete category"
                aria-label={`Delete ${node.name}`}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </td>
        )}
      </tr>
      {depth === 0 &&
        hasChildren &&
        expanded &&
        node.children.map((child) => (
          <CategoryRow
            key={child.id}
            node={{ ...child, parent_name: node.name }}
            depth={1}
            canEdit={canEdit}
            onAddChild={onAddChild}
            onEdit={onEdit}
            onDelete={onDelete}
            expanded
            onToggle={() => {}}
          />
        ))}
    </>
  );
}

export default function Categories() {
  const toast = useToast();
  const [data, setData] = useState(null); // { categories, can_edit }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [modal, setModal] = useState(null); // { mode, initial } | null
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminService
      .listCategories()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load categories.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const toggle = (id) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await adminService.deleteCategory(deleteTarget.id);
      toast.success(res.message || 'Category deleted.');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete the category.', 5500);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const categories = data?.categories || [];
  const canEdit = !!data?.can_edit;
  const totalSubs = categories.reduce((sum, c) => sum + (c.children?.length || 0), 0);

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Categories"
        description={
          canEdit
            ? 'Organise the store into top-level collections and subcategories. Products live in subcategories.'
            : 'These are the categories you look after. Category changes are managed by the store owner.'
        }
        actions={
          canEdit ? (
            <button type="button" onClick={() => setModal({ mode: 'create', initial: null })} className="btn-primary btn-md">
              <Plus size={16} aria-hidden="true" /> New category
            </button>
          ) : null
        }
      />

      {data && !canEdit && (
        <Notice className="mb-5">
          You have read-only access to categories. Product, inventory, order and report permissions are still scoped to your
          assigned categories.
        </Notice>
      )}

      {loading && !data ? (
        <Card className="p-6">
          <div className="space-y-4" aria-hidden="true">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <div className="skeleton h-11 w-9 rounded-md" />
                <div className="skeleton h-4 w-40 rounded-full" />
                <div className="skeleton ml-auto h-4 w-20 rounded-full" />
              </div>
            ))}
          </div>
        </Card>
      ) : error && !data ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : categories.length === 0 ? (
        <Card className="flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
            <FolderTree size={24} strokeWidth={1.4} aria-hidden="true" />
          </span>
          <p className="font-display text-xl font-semibold tracking-tight text-ink">No categories yet</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            {canEdit ? 'Create a top-level category such as Women or Kids, then add subcategories under it.' : 'No categories have been assigned to you yet.'}
          </p>
          {canEdit && (
            <button type="button" onClick={() => setModal({ mode: 'create', initial: null })} className="btn-primary btn-md mt-5">
              <Plus size={16} aria-hidden="true" /> New category
            </button>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3.5 text-[12.5px] text-muted">
            <span>
              <span className="font-semibold text-ink">{categories.length}</span> top-level categor{categories.length === 1 ? 'y' : 'ies'}
            </span>
            <span>
              <span className="font-semibold text-ink">{totalSubs}</span> subcategor{totalSubs === 1 ? 'y' : 'ies'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Level</th>
                  <th>Products</th>
                  <th>Order</th>
                  <th>Status</th>
                  {canEdit && <th className="text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {categories.map((root) => (
                  <CategoryRow
                    key={root.id}
                    node={root}
                    depth={0}
                    canEdit={canEdit}
                    onAddChild={(node) => setModal({ mode: 'create', initial: { parentId: node.id } })}
                    onEdit={(node) => {
                      const parent = node.parent_id ? categories.find((c) => c.id === node.parent_id) : null;
                      const fresh = parent ? parent.children.find((c) => c.id === node.id) || node : node;
                      setModal({ mode: 'edit', initial: fresh });
                    }}
                    onDelete={(node) => setDeleteTarget(node)}
                    expanded={!collapsed.has(root.id)}
                    onToggle={() => toggle(root.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <CategoryModal
        open={!!modal}
        mode={modal?.mode}
        initial={modal?.initial}
        roots={categories}
        onClose={() => setModal(null)}
        onSaved={() => {
          setModal(null);
          load();
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        busy={deleting}
        title="Delete this category?"
        confirmLabel="Delete category"
      >
        <p>
          <span className="font-semibold text-ink">“{deleteTarget?.name}”</span> will be permanently removed.
        </p>
        <p className="mt-2 text-[13px] text-muted">
          Categories that still contain subcategories or products can’t be deleted — move or remove those first.
        </p>
      </ConfirmDialog>
    </>
  );
}
