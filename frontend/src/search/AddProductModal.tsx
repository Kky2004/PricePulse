import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Modal } from '../ui/Modal';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { createCustomTrack } from '../services/compareService';
import { ApiError } from '../services/Apicache';
import { resetSearchCache } from './searchData';

interface AddProductModalProps {
  open: boolean;
  onClose: () => void;
  /** Existing values, offered as suggestions. */
  categories: string[];
  stores: string[];
  onAdded: () => void;
}

const EMPTY = { name: '', brand: '', category: '', store: '', price: '', url: '' };

/** Admin only: the server refuses everyone else with 403, whatever the UI shows. */
export function AddProductModal({ open, onClose, categories, stores, onAdded }: AddProductModalProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof EMPTY | 'form', string>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(EMPTY);
      setErrors({});
    }
  }, [open]);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!form.name.trim()) next.name = 'Enter the product name.';
    if (!form.brand.trim()) next.brand = 'Enter the brand.';
    if (!form.category.trim()) next.category = 'Enter a category.';
    if (!form.store.trim()) next.store = 'Enter the store.';
    if (!(Number(form.price) > 0)) next.price = 'Enter a price above ₹0.';
    if (form.url && !/^https?:\/\/\S+$/i.test(form.url.trim())) next.url = 'Enter a full link starting with https://';
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const { product } = await createCustomTrack({
        name: form.name.trim(),
        brand: form.brand.trim(),
        category: form.category.trim(),
        store: form.store.trim(),
        currentPrice: Number(form.price),
        productUrl: form.url.trim() || undefined,
      });
      resetSearchCache();
      onAdded();
      onClose();
      toast('success', `Added ${product.title}.`);
      navigate(`/product/${product.id}`);
    } catch (err) {
      setErrors({
        form:
          err instanceof ApiError && err.status === 403
            ? 'Only admins can add products.'
            : err instanceof ApiError && err.detail
              ? err.detail
              : 'Could not add the product. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add a product" description="Creates the product and its first store price.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {errors.form && (
          <p role="alert" className="rounded-control bg-error-bg px-3 py-2.5 text-sm text-error-fg">{errors.form}</p>
        )}
        <TextField label="Product name" value={form.name} onChange={set('name')} maxLength={255} error={errors.name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Brand" value={form.brand} onChange={set('brand')} maxLength={255} error={errors.brand} />
          <TextField label="Category" value={form.category} onChange={set('category')} maxLength={100} list="add-product-categories" error={errors.category} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Store" value={form.store} onChange={set('store')} maxLength={100} list="add-product-stores" error={errors.store} />
          <TextField label="Current price (₹)" inputMode="decimal" value={form.price} onChange={set('price')} error={errors.price} />
        </div>
        <TextField label="Link to the product (optional)" type="url" value={form.url} onChange={set('url')} hint="The store's page for this product." error={errors.url} />
        <datalist id="add-product-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <datalist id="add-product-stores">{stores.map((s) => <option key={s} value={s} />)}</datalist>
        <div className="flex items-center gap-4 pt-1">
          <Button type="submit" disabled={busy} className="flex-1">{busy ? 'Adding…' : 'Add product'}</Button>
          <Button variant="link" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}
