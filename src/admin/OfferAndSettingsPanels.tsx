import React, { useRef, useState } from 'react';
import { Eye, EyeOff, Image as ImageIcon, Loader2, RotateCcw, Truck, Upload } from 'lucide-react';
import { CURRENT_OFFER } from '../data/offer';
import { DEFAULT_EXTRA_KG_FEE, DEFAULT_FIRST_KG_FEE } from '../utils/deliveryFee';
import { StoreSettings } from '../utils/productOverrides';

/** Compresses an uploaded image file to a crisp 1200x900 max WebP data URL (< 150 KB). */
async function compressBannerToWebP(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxW = 1200;
  const scale = Math.min(1, maxW / bitmap.width);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const dataUrl = canvas.toDataURL('image/webp', 0.85);
  if (dataUrl.length > 420_000) {
    return canvas.toDataURL('image/webp', 0.68);
  }
  return dataUrl;
}

export const OfferBannerPanel: React.FC<{
  settings: StoreSettings;
  saving: boolean;
  onSave: (patch: Partial<StoreSettings>, message: string) => Promise<boolean>;
}> = ({ settings, saving, onSave }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [image, setImage] = useState(settings.offerImage ?? '');
  const [title, setTitle] = useState(settings.offerTitle ?? '');
  const [href, setHref] = useState(settings.offerHref ?? '');
  const [hidden, setHidden] = useState(Boolean(settings.offerHidden));
  const [imgError, setImgError] = useState<string | null>(null);

  const previewImage = hidden ? '' : (image.trim() || CURRENT_OFFER.image);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImgError(null);
    try {
      const webp = await compressBannerToWebP(file);
      setImage(webp);
      setHidden(false);
    } catch {
      setImgError('Could not read that image. Try a JPG, PNG, or WebP file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(
      {
        offerImage: image.trim() || '',
        offerTitle: title.trim() || '',
        offerHref: href.trim() || '',
        offerHidden: hidden
      },
      'Offer banner updated.'
    );
  };

  const handleReset = async () => {
    setImage('');
    setTitle('');
    setHref('');
    setHidden(false);
    await onSave(
      { offerImage: '', offerTitle: '', offerHref: '', offerHidden: false },
      'Offer banner reset to default.'
    );
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-6 rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Home Page Offer Banner</h2>
            <p className="text-xs text-zinc-400 mt-0.5">Recommended size: 1200 × 900 px (4:3 landscape).</p>
          </div>
          <button
            type="button"
            onClick={() => setHidden(v => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
              hidden
                ? 'bg-red-950/50 border-red-800 text-red-200'
                : 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
            }`}
          >
            {hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {hidden ? 'Banner Hidden' : 'Banner Visible'}
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-zinc-300">Upload Banner Image</label>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-white cursor-pointer border border-zinc-700"
            >
              <Upload className="w-4 h-4 text-amber-400" />
              Choose image from device
            </button>
            {image && (
              <button
                type="button"
                onClick={() => setImage('')}
                className="px-3.5 py-2.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                Use default banner
              </button>
            )}
          </div>
          {imgError && <p className="text-xs text-red-300">{imgError}</p>}
        </div>

        <div>
          <label htmlFor="offer-img-url" className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Or paste image URL / path
          </label>
          <input
            id="offer-img-url"
            type="text"
            value={image.startsWith('data:') ? '(Uploaded custom image)' : image}
            onChange={e => setImage(e.target.value)}
            readOnly={image.startsWith('data:')}
            placeholder="/images/offers/christmas-sale.webp"
            className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="offer-title" className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Offer Name (used in WhatsApp message when clicked)
          </label>
          <input
            id="offer-title"
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder={CURRENT_OFFER.title || 'e.g. Christmas Mega Sale'}
            className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="offer-href" className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Custom Click Link (optional — leave blank for WhatsApp)
          </label>
          <input
            id="offer-href"
            type="text"
            value={href}
            onChange={e => setHref(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to default
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Offer Banner
          </button>
        </div>
      </div>

      <div className="lg:col-span-6 rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Live Preview on Home Page</p>
        {previewImage ? (
          <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800">
            <img src={previewImage} alt="Offer banner preview" className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className="aspect-[4/3] w-full rounded-2xl bg-zinc-950 border-2 border-dashed border-zinc-700 flex flex-col items-center justify-center gap-2 text-zinc-400 text-sm">
            <ImageIcon className="w-8 h-8 text-zinc-600" />
            <span>{hidden ? 'Banner hidden — showing "New offers coming soon"' : 'No banner image set'}</span>
          </div>
        )}
      </div>
    </form>
  );
};

export const CourierAndStorePanel: React.FC<{
  settings: StoreSettings;
  saving: boolean;
  onSave: (patch: Partial<StoreSettings>, message: string) => Promise<boolean>;
}> = ({ settings, saving, onSave }) => {
  const [firstKgFee, setFirstKgFee] = useState(String(settings.firstKgFee ?? DEFAULT_FIRST_KG_FEE));
  const [extraKgFee, setExtraKgFee] = useState(String(settings.extraKgFee ?? DEFAULT_EXTRA_KG_FEE));
  const [storeDiscountPct, setStoreDiscountPct] = useState(String(settings.storeDiscountPct ?? 10));

  const parsedFirst = Math.max(0, Math.round(Number(firstKgFee) || 0));
  const parsedExtra = Math.max(0, Math.round(Number(extraKgFee) || 0));
  const parsedDisc = Math.min(90, Math.max(0, Number(storeDiscountPct) || 0));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(
      {
        firstKgFee: parsedFirst,
        extraKgFee: parsedExtra,
        storeDiscountPct: parsedDisc
      },
      'Courier & store settings saved.'
    );
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-5">
        <div className="flex items-center gap-2.5">
          <Truck className="w-5 h-5 text-amber-400" />
          <div>
            <h2 className="text-base font-bold text-white">Courier Charges &amp; Storewide Discount</h2>
            <p className="text-xs text-zinc-400">Changes apply to the cart, checkout, and storefront immediately.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="first-kg-fee" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              First 1 kg Courier Rate (Kalutara base, Rs.)
            </label>
            <input
              id="first-kg-fee"
              type="number"
              min={0}
              step={10}
              value={firstKgFee}
              onChange={e => setFirstKgFee(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
            />
            <p className="text-[11px] text-zinc-500 mt-1">Other districts adjust by their distance (+Rs. 100 Colombo, etc.).</p>
          </div>

          <div>
            <label htmlFor="extra-kg-fee" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              After 1st kg Rate (per extra kg, Rs.)
            </label>
            <input
              id="extra-kg-fee"
              type="number"
              min={0}
              step={10}
              value={extraKgFee}
              onChange={e => setExtraKgFee(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
            />
            <p className="text-[11px] text-zinc-500 mt-1">Charged for each additional kg above 1 kg.</p>
          </div>
        </div>

        <div className="pt-2 border-t border-zinc-800">
          <label htmlFor="store-discount" className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Default Storewide ERP Discount (%)
          </label>
          <input
            id="store-discount"
            type="number"
            min={0}
            max={90}
            step={1}
            value={storeDiscountPct}
            onChange={e => setStoreDiscountPct(e.target.value)}
            className="w-full sm:w-56 rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-400 focus:outline-none"
          />
          <p className="text-[11px] text-zinc-500 mt-1">
            Applies to all ERP items unless you set a custom price or bulk discount on specific products. Set 0 for no storewide discount.
          </p>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Settings
          </button>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-3 h-fit">
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Live Courier Calculation Preview</p>
        <div className="space-y-2.5 text-sm">
          <div className="flex justify-between py-2 border-b border-zinc-800 text-zinc-300">
            <span>Kalutara · 1 kg parcel</span>
            <span className="font-bold text-white">Rs. {parsedFirst.toLocaleString()}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-zinc-800 text-zinc-300">
            <span>Kalutara · 3 kg drill</span>
            <span className="font-bold text-white">Rs. {(parsedFirst + 2 * parsedExtra).toLocaleString()}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-zinc-800 text-zinc-300">
            <span>Colombo · 1 kg parcel</span>
            <span className="font-bold text-white">Rs. {(parsedFirst + 100).toLocaleString()}</span>
          </div>
          <div className="flex justify-between py-2 text-zinc-300">
            <span>Colombo · 3 kg drill</span>
            <span className="font-bold text-amber-400">Rs. {(parsedFirst + 100 + 2 * parsedExtra).toLocaleString()}</span>
          </div>
        </div>
      </div>
    </form>
  );
};
