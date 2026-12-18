import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Lock, RotateCcw, Upload, X } from 'lucide-react';
import { Product } from '../types';
import { CATEGORIES } from '../data/mockProducts';
import { EDITABLE_FIELDS, EditableField, ProductOverride } from '../utils/productOverrides';

export interface EditorTarget {
  /** Product as currently shown on the site (ERP values with saved edits applied). */
  product: Product;
  /** Pure ERP values; absent for products that were added in the admin panel. */
  base?: Product;
  override?: ProductOverride;
}

interface Props {
  /** `null` opens the form for a brand-new product. */
  target: EditorTarget | null;
  saving: boolean;
  error: string | null;
  isSkuTaken: (sku: string) => boolean;
  onSave: (sku: string, fields: ProductOverride, isNew: boolean) => void;
  onReset: (sku: string) => void;
  onClose: () => void;
}

type FormValues = Record<EditableField, string>;

const CATEGORY_OPTIONS = [
  ...CATEGORIES.map(c => ({ id: c.id, name: c.name })),
  { id: 'accessories', name: 'Accessories & Hardware' }
];

const EMPTY_FORM: FormValues = {
  name: '',
  price: '',
  stockQuantity: '0',
  category: 'accessories',
  brand: 'Tools Mahagedara',
  image: '',
  description: ''
};

function toForm(product: Product): FormValues {
  return {
    name: product.name,
    price: String(product.price),
    stockQuantity: String(product.stockQuantity),
    category: product.category,
    brand: product.brand,
    image: product.image,
    description: product.description
  };
}

function isValidImage(url: string): boolean {
  return (
    /^https?:\/\//i.test(url) ||
    (url.startsWith('/') && !url.startsWith('//')) ||
    /^data:image\/(webp|png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(url)
  );
}

async function compressProductImageToWebP(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 600;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const dataUrl = canvas.toDataURL('image/webp', 0.82);
  return dataUrl.length > 200_000 ? canvas.toDataURL('image/webp', 0.65) : dataUrl;
}

function parseField(field: EditableField, raw: string): string | number {
  if (field === 'price') return Math.round(Number(raw) * 100) / 100;
  if (field === 'stockQuantity') return Math.round(Number(raw));
  return raw.trim();
}

const inputClass =
  'w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none';
const labelClass = 'block text-xs font-semibold text-zinc-300 mb-1.5';

export const ProductEditor: React.FC<Props> = ({ target, saving, error, isSkuTaken, onSave, onReset, onClose }) => {
  const isNew = target === null;
  const isCustom = isNew || Boolean(target.override?.custom);
  const initial = useMemo(() => (target ? toForm(target.product) : EMPTY_FORM), [target]);

  // Locked ERP MRP (for ERP products, never editable)
  const erpMrp = !isCustom && target?.base
    ? (Number(target.base.originalPrice) || target.base.price)
    : 0;

  const initialDiscountPct = target
    ? (target.override?.discountPercentage ?? target.product.discountPercentage ?? 10)
    : 10;

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [values, setValues] = useState<FormValues>(initial);
  const [sku, setSku] = useState('');
  const [discountMode, setDiscountMode] = useState<'rate' | 'amount'>('rate');
  const [discountRate, setDiscountRate] = useState<string>(String(initialDiscountPct));
  const [discountAmount, setDiscountAmount] = useState<string>(() => {
    if (!isCustom && erpMrp > 0 && target) {
      return String(Math.max(0, Math.round(erpMrp - target.product.price)));
    }
    return '0';
  });
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [saving, onClose]);

  const set = (field: EditableField) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setValues(prev => ({ ...prev, [field]: e.target.value }));
    setProblem(null);
  };

  const categoryOptions = CATEGORY_OPTIONS.some(c => c.id === values.category)
    ? CATEGORY_OPTIONS
    : [...CATEGORY_OPTIONS, { id: values.category, name: values.category }];

  const hasSavedEdits = !isCustom && (
    EDITABLE_FIELDS.some(f => target?.override?.[f] !== undefined) ||
    target?.override?.discountPercentage !== undefined ||
    target?.override?.originalPrice !== undefined
  );
  const imagePreview = values.image.trim();

  // Compute live price after discount for ERP products
  const parsedRate = Math.min(95, Math.max(0, Number(discountRate) || 0));
  const parsedAmount = Math.min(erpMrp, Math.max(0, Number(discountAmount) || 0));
  const finalErpPrice = !isCustom && erpMrp > 0
    ? (discountMode === 'rate'
        ? Math.round(erpMrp * (1 - parsedRate / 100))
        : Math.max(0, Math.round(erpMrp - parsedAmount)))
    : Number(values.price) || 0;
  const effectiveDiscountPct = !isCustom && erpMrp > 0
    ? (discountMode === 'rate'
        ? Math.round(parsedRate * 100) / 100
        : Math.round(((erpMrp - finalErpPrice) / erpMrp) * 100))
    : 0;
  const effectiveDiscountAmt = !isCustom && erpMrp > 0 ? Math.max(0, Math.round(erpMrp - finalErpPrice)) : 0;

  const handleRateChange = (raw: string) => {
    setDiscountRate(raw);
    const r = Math.min(95, Math.max(0, Number(raw) || 0));
    if (erpMrp > 0) {
      setDiscountAmount(String(Math.round(erpMrp * (r / 100))));
    }
    setProblem(null);
  };

  const handleAmountChange = (raw: string) => {
    setDiscountAmount(raw);
    const amt = Math.min(erpMrp, Math.max(0, Number(raw) || 0));
    if (erpMrp > 0) {
      setDiscountRate(String(Math.round((amt / erpMrp) * 1000) / 10));
    }
    setProblem(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const name = values.name.trim();
    const price = !isCustom && erpMrp > 0 ? finalErpPrice : Number(values.price);
    const stock = Number(values.stockQuantity);
    const image = values.image.trim();

    if (!name) return setProblem('Please enter a product name.');
    if (isCustom && (values.price.trim() === '' || !Number.isFinite(price) || price < 0)) return setProblem('Please enter a valid price.');
    if (values.stockQuantity.trim() === '' || !Number.isFinite(stock) || stock < 0) return setProblem('Please enter a valid stock quantity.');
    if (image && !isValidImage(image)) return setProblem('The image link must start with https:// (or / for a file on this site).');

    if (isNew) {
      const newSku = sku.trim() || `TM-${Date.now().toString(36).toUpperCase()}`;
      if (newSku.length > 120) return setProblem('The product code is too long.');
      if (isSkuTaken(newSku)) return setProblem('Another product already uses this product code.');

      const fields: ProductOverride = {};
      for (const field of EDITABLE_FIELDS) {
        const value = parseField(field, values[field]);
        if (value !== '') (fields as any)[field] = value;
      }
      return onSave(newSku, fields, true);
    }

    // Existing product: only store what differs from the ERP, so untouched fields keep following it
    const fields: ProductOverride = {};
    for (const field of EDITABLE_FIELDS) {
      if (field === 'price' && !isCustom && erpMrp > 0) continue; // handled below with discount
      const saved = target.override?.[field];
      if (values[field] === initial[field]) {
        if (saved !== undefined) (fields as any)[field] = saved;
        continue;
      }
      const value = parseField(field, values[field]);
      if (value === '') continue; // cleared: fall back to the default
      if (!isCustom && target.base && value === target.base[field]) continue; // back to the ERP value
      (fields as any)[field] = value;
    }

    if (!isCustom && erpMrp > 0) {
      if (finalErpPrice !== target.base?.price || effectiveDiscountPct !== (target.base?.discountPercentage ?? 10)) {
        fields.price = finalErpPrice;
        fields.originalPrice = erpMrp;
        fields.discountPercentage = effectiveDiscountPct;
      }
    }
    onSave(target.product.sku, fields, false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-zinc-900 border border-zinc-800 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-zinc-800">
          <div className="min-w-0">
            <h2 id="editor-title" className="text-lg text-white">{isNew ? 'Add a product' : 'Edit product'}</h2>
            {!isNew && <p className="text-xs text-zinc-400 font-mono truncate mt-0.5">Code: {target.product.sku}</p>}
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="p-2 -m-1 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {isNew && (
            <div>
              <label htmlFor="f-sku" className={labelClass}>Product code (SKU) <span className="font-normal text-zinc-500">- optional</span></label>
              <input id="f-sku" value={sku} onChange={e => { setSku(e.target.value); setProblem(null); }} className={inputClass} placeholder="Leave empty to create one automatically" maxLength={120} />
            </div>
          )}

          <div>
            <label htmlFor="f-name" className={labelClass}>Name</label>
            <input id="f-name" value={values.name} onChange={set('name')} className={inputClass} maxLength={200} autoFocus={isNew} />
          </div>

          {!isCustom && erpMrp > 0 ? (
            <div className="rounded-2xl bg-zinc-950/80 border border-zinc-800 p-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="f-mrp" className={labelClass}>
                    <span className="inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-zinc-400" />
                      ERP MRP (Read-only)
                    </span>
                  </label>
                  <input
                    id="f-mrp"
                    type="text"
                    readOnly
                    disabled
                    value={`Rs. ${erpMrp.toLocaleString()}`}
                    className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-400 font-semibold cursor-not-allowed"
                  />
                </div>
                <div>
                  <label htmlFor="f-stock" className={labelClass}>Stock quantity</label>
                  <input id="f-stock" type="number" inputMode="numeric" min="0" step="1" value={values.stockQuantity} onChange={set('stockQuantity')} className={inputClass} />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-300">Discount (Default 10%)</span>
                  <div className="inline-flex rounded-lg bg-zinc-900 border border-zinc-800 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setDiscountMode('rate')}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${discountMode === 'rate' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'}`}
                    >
                      Rate (%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountMode('amount')}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${discountMode === 'amount' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'}`}
                    >
                      Amount (Rs.)
                    </button>
                  </div>
                </div>

                {discountMode === 'rate' ? (
                  <div>
                    <input
                      id="f-disc-rate"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="95"
                      step="0.5"
                      value={discountRate}
                      onChange={e => handleRateChange(e.target.value)}
                      aria-label="Discount rate percentage"
                      className={inputClass}
                      placeholder="10"
                    />
                  </div>
                ) : (
                  <div>
                    <input
                      id="f-disc-amount"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max={erpMrp}
                      step="1"
                      value={discountAmount}
                      onChange={e => handleAmountChange(e.target.value)}
                      aria-label="Discount amount in Rs."
                      className={inputClass}
                      placeholder="0"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                <div>
                  <p className="text-xs text-zinc-400">Price after discount</p>
                  <p className="text-[11px] text-zinc-500">
                    {effectiveDiscountAmt > 0
                      ? `Saving Rs. ${effectiveDiscountAmt.toLocaleString()} (${effectiveDiscountPct}% off)`
                      : 'No discount applied'}
                  </p>
                </div>
                <p className="text-xl font-black text-amber-400 tabular-nums">
                  Rs. {finalErpPrice.toLocaleString()}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="f-price" className={labelClass}>Price (Rs.)</label>
                <input id="f-price" type="number" inputMode="decimal" min="0" step="any" value={values.price} onChange={set('price')} className={inputClass} />
              </div>
              <div>
                <label htmlFor="f-stock" className={labelClass}>Stock quantity</label>
                <input id="f-stock" type="number" inputMode="numeric" min="0" step="1" value={values.stockQuantity} onChange={set('stockQuantity')} className={inputClass} />
              </div>
            </div>
          )}

          {!isCustom && (
            <p className="text-xs text-zinc-400 leading-relaxed -mt-1">
              MRP and stock come from the ERP system. Discount and stock edits stay until you reset them.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="f-category" className={labelClass}>Category</label>
              <select id="f-category" value={values.category} onChange={set('category')} className={inputClass}>
                {categoryOptions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="f-brand" className={labelClass}>Brand</label>
              <input id="f-brand" value={values.brand} onChange={set('brand')} className={inputClass} maxLength={60} />
            </div>
          </div>

          <div>
            <label htmlFor="f-image" className={labelClass}>Product image</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async e => {
                const file = e.target.files?.[0];
                if (!file) return;
                setProblem(null);
                try {
                  const webp = await compressProductImageToWebP(file);
                  setValues(prev => ({ ...prev, image: webp }));
                } catch {
                  setProblem('Could not read that image. Try a JPG, PNG, or WebP file.');
                } finally {
                  e.target.value = '';
                }
              }}
            />
            <div className="flex gap-3 items-start">
              <div className="w-16 h-16 shrink-0 rounded-xl bg-white border border-zinc-700 overflow-hidden flex items-center justify-center">
                {imagePreview && isValidImage(imagePreview) && (
                  <img key={imagePreview} src={imagePreview} alt="" className="w-full h-full object-contain" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
                )}
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    Upload image
                  </button>
                  {values.image.startsWith('data:') && (
                    <button
                      type="button"
                      onClick={() => setValues(prev => ({ ...prev, image: initial.image }))}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                    >
                      Revert image
                    </button>
                  )}
                </div>
                <input
                  id="f-image"
                  value={values.image.startsWith('data:') ? '(Uploaded image ready to save)' : values.image}
                  onChange={set('image')}
                  readOnly={values.image.startsWith('data:')}
                  className={inputClass}
                  placeholder="Or paste image link (https://...)"
                  maxLength={600}
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="f-description" className={labelClass}>Description</label>
            <textarea id="f-description" value={values.description} onChange={set('description')} rows={4} className={`${inputClass} resize-y`} maxLength={2000} />
          </div>
        </div>

        <div className="px-5 py-4 border-t border-zinc-800 space-y-3">
          {(problem || error) && (
            <p role="alert" className="text-sm text-red-300 bg-red-950/60 border border-red-900 rounded-xl px-3.5 py-2.5">{problem || error}</p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            {hasSavedEdits && (
              <button
                type="button"
                onClick={() => onReset(target.product.sku)}
                disabled={saving}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
                Reset to ERP values
              </button>
            )}
            <div className="flex-1" />
            <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold cursor-pointer disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {isNew ? 'Add product' : 'Save changes'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
