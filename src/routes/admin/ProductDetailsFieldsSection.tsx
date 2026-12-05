import React from 'react';
import { inputCls } from './adminTypes';
import type { ProductFormData } from './ProductFormModal';

interface ProductDetailsFieldsSectionProps {
  formData: ProductFormData;
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>;
}

export function ProductDetailsFieldsSection({
  formData,
  setFormData,
}: ProductDetailsFieldsSectionProps) {
  return (
    <div className="border-t border-gray-100 pt-5 space-y-5">
      <div>
        <p className="text-xs font-bold text-primary uppercase tracking-wider mb-1">
          5. Product Page Details Tabs (Story, Materials, Styling &amp; Care)
        </p>
        <p className="text-xs text-gray-400">
          Customize the 4 tabs shown under &ldquo;The details&rdquo; on the product page. Leave any optional box blank to use the built-in default copy.
        </p>
      </div>

      {/* Tab 1: Artisan Story & Craft */}
      <div className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-4 space-y-3">
        <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">
          Tab 1: Artisan Story &amp; Craft
        </p>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Product Description
          </label>
          <textarea
            rows={2}
            placeholder="Detailed craft, comfort, and fit overview..."
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className={inputCls + ' resize-none'}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Artisan Fair-Craft Callout Quote (Optional)
          </label>
          <input
            type="text"
            placeholder="Default: Every CraftYourSole pair is stitched by generational artisans..."
            value={formData.craftNote || ''}
            onChange={(e) => setFormData({ ...formData, craftNote: e.target.value })}
            className={inputCls}
          />
        </div>
      </div>

      {/* Tab 2: Materials & Shoe Anatomy */}
      <div className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-4 space-y-3">
        <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">
          Tab 2: Materials &amp; Shoe Anatomy
        </p>
        <p className="text-[11px] text-gray-500">
          Uses Upper, Sole, Insole, Artisan Region (Section 2) plus Water Resistance &amp; Best For.
        </p>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Water Resistance (Storefront Filter)
          </label>
          <select
            value={formData.isWaterproof ? 'waterproof' : 'non-waterproof'}
            onChange={(e) =>
              setFormData({ ...formData, isWaterproof: e.target.value === 'waterproof' })
            }
            className={inputCls + ' cursor-pointer'}
          >
            <option value="non-waterproof">Non-Waterproof</option>
            <option value="waterproof">Waterproof</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Materials Overview Note (Optional)
          </label>
          <textarea
            rows={2}
            placeholder="Optional intro paragraph above the Upper / Sole / Insole specification table..."
            value={formData.materialsNote || ''}
            onChange={(e) => setFormData({ ...formData, materialsNote: e.target.value })}
            className={inputCls + ' resize-none'}
          />
        </div>
      </div>

      {/* Tab 3: Occasions & Styling */}
      <div className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-4 space-y-3">
        <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">
          Tab 3: Occasions &amp; Styling
        </p>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Best For (Ideal Occasions)
          </label>
          <input
            type="text"
            placeholder="e.g. Daily Wear, Walking & Travel"
            value={formData.idealFor}
            onChange={(e) => setFormData({ ...formData, idealFor: e.target.value })}
            className={inputCls}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <input
              type="text"
              placeholder="Heading 1 (e.g. Traditional attire)"
              value={formData.stylingTitle1 || ''}
              onChange={(e) => setFormData({ ...formData, stylingTitle1: e.target.value })}
              className={inputCls + ' text-xs font-semibold'}
            />
            <textarea
              rows={2}
              placeholder="Description 1..."
              value={formData.stylingDesc1 || ''}
              onChange={(e) => setFormData({ ...formData, stylingDesc1: e.target.value })}
              className={inputCls + ' text-xs resize-none'}
            />
          </div>
          <div className="space-y-1.5">
            <input
              type="text"
              placeholder="Heading 2 (e.g. Indo-western)"
              value={formData.stylingTitle2 || ''}
              onChange={(e) => setFormData({ ...formData, stylingTitle2: e.target.value })}
              className={inputCls + ' text-xs font-semibold'}
            />
            <textarea
              rows={2}
              placeholder="Description 2..."
              value={formData.stylingDesc2 || ''}
              onChange={(e) => setFormData({ ...formData, stylingDesc2: e.target.value })}
              className={inputCls + ' text-xs resize-none'}
            />
          </div>
          <div className="space-y-1.5">
            <input
              type="text"
              placeholder="Heading 3 (e.g. All-day wear)"
              value={formData.stylingTitle3 || ''}
              onChange={(e) => setFormData({ ...formData, stylingTitle3: e.target.value })}
              className={inputCls + ' text-xs font-semibold'}
            />
            <textarea
              rows={2}
              placeholder="Description 3..."
              value={formData.stylingDesc3 || ''}
              onChange={(e) => setFormData({ ...formData, stylingDesc3: e.target.value })}
              className={inputCls + ' text-xs resize-none'}
            />
          </div>
        </div>
      </div>

      {/* Tab 4: Care Instructions */}
      <div className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-4 space-y-2">
        <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">
          Tab 4: Care Instructions
        </p>
        <label className="block text-xs font-semibold text-gray-700">
          Bullet Points (one instruction per line)
        </label>
        <textarea
          rows={4}
          placeholder={
            'Brush off surface dust with a soft brush or dry microfibre cloth.\nDon’t submerge in water or machine-wash.\nIf wet, air-dry naturally away from direct sun or heat.\nStore in a breathable cotton bag with shoe trees to keep the shape.'
          }
          value={formData.careInstructionsText || ''}
          onChange={(e) => setFormData({ ...formData, careInstructionsText: e.target.value })}
          className={inputCls + ' resize-y'}
        />
      </div>
    </div>
  );
}
