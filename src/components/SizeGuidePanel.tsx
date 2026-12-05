import { useState } from 'react';
import {
  ADULT_BUFFER_CM,
  KIDS_BUFFER_CM,
  formatCmRange,
  formatInchRange,
  getCategoryMeta,
  recommendSizeFromFootLength,
  sizeLabelsMatch,
  type SizeGuideCategoryId,
} from '../constants/sizeGuide';
import { useSizeGuide } from '../context/SizeGuideContext';

export interface SizeGuidePanelProps {
  /** Initial category tab (defaults to 'men' or first active category). */
  initialCategory?: SizeGuideCategoryId;
  /** Currently selected product size (highlighted in the table when present). */
  selectedSize?: string;
  /** Compact mode for modals (slightly tighter padding). */
  compact?: boolean;
  /** Optional callback when a user clicks a recommended size. */
  onSelectSize?: (sizeLabel: string) => void;
}

export function SizeGuidePanel({
  initialCategory = 'men',
  selectedSize,
  compact = false,
  onSelectSize,
}: SizeGuidePanelProps) {
  const { categories, rowsByCategory } = useSizeGuide();
  const [selectedCategory, setSelectedCategory] = useState<SizeGuideCategoryId>(initialCategory);
  const [rawCmInput, setRawCmInput] = useState('');
  const [youthAsAdult, setYouthAsAdult] = useState(false);

  const activeCategory = categories.some((c) => c.id === selectedCategory)
    ? selectedCategory
    : (categories[0]?.id ?? initialCategory);

  const meta = getCategoryMeta(activeCategory, categories);
  const rows = rowsByCategory[activeCategory] ?? [];

  const bufferOverride =
    activeCategory === 'youth'
      ? youthAsAdult
        ? ADULT_BUFFER_CM
        : KIDS_BUFFER_CM
      : undefined;

  const parsedCm = parseFloat(rawCmInput);
  const recommendation =
    rawCmInput.trim() !== '' && Number.isFinite(parsedCm) && parsedCm >= 5 && parsedCm <= 36
      ? recommendSizeFromFootLength(parsedCm, activeCategory, bufferOverride, rowsByCategory, categories)
      : null;

  const activeBufferCm = bufferOverride ?? meta.defaultBufferCm;

  return (
    <div className="space-y-4">
      {/* Category Tabs */}
      {categories.length > 0 && (
        <div
          role="tablist"
          aria-label="Footwear sizing categories"
          className="flex flex-wrap gap-1.5"
        >
          {categories.map((cat) => {
            const isActive = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-gray-900 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {compact ? cat.shortLabel : cat.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Category Subtitle + Buffer Rule */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50/80 px-4 py-3">
        <div>
          <p className="text-xs font-bold text-gray-900">{meta.label}</p>
          {meta.subtitle && <p className="text-[11px] text-gray-600 mt-0.5">{meta.subtitle}</p>}
        </div>
        {activeCategory === 'youth' ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setYouthAsAdult(false)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                !youthAsAdult
                  ? 'bg-primary text-white'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
              }`}
            >
              Kids (+1.0 cm)
            </button>
            <button
              type="button"
              onClick={() => setYouthAsAdult(true)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                youthAsAdult
                  ? 'bg-primary text-white'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
              }`}
            >
              Petite Adult (+0.5 cm)
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-primary border border-primary/20 shrink-0 w-fit">
            Buffer: +{activeBufferCm.toFixed(1)} cm ({meta.isKids ? 'Kids growing room' : 'Adult comfort'})
          </span>
        )}
      </div>

      {/* Interactive Foot-Length Size Finder */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <label
              htmlFor="size-guide-foot-cm"
              className="block text-xs font-bold uppercase tracking-wider text-gray-900"
            >
              Foot-Length Size Finder
            </label>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Enter your raw heel-to-toe measurement in cm. We automatically add{' '}
              <strong className="text-gray-800">+{activeBufferCm.toFixed(1)} cm</strong>{' '}
              ({meta.isKids || activeBufferCm >= 1 ? 'kids growing room' : 'adult comfort'}) before matching.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              id="size-guide-foot-cm"
              type="text"
              inputMode="decimal"
              value={rawCmInput}
              onChange={(e) => setRawCmInput(e.target.value.replace(/[^0-9.]/g, '').slice(0, 5))}
              placeholder={activeCategory === 'eu' ? 'e.g. 9.2' : activeCategory === 'kids' ? 'e.g. 15.0' : 'e.g. 25.5'}
              className="w-28 rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 text-xs font-bold text-gray-900 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <span className="text-xs font-semibold text-gray-500">cm</span>
            {rawCmInput && (
              <button
                type="button"
                onClick={() => setRawCmInput('')}
                className="text-[11px] font-semibold text-gray-500 hover:text-gray-900 cursor-pointer px-1.5"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {recommendation && (
          <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-primary/5 border border-primary/20 px-3.5 py-2.5 text-xs">
            <div className="text-gray-700">
              <span className="font-semibold text-gray-900">
                {recommendation.rawFootLengthCm.toFixed(1)} cm
              </span>{' '}
              + {recommendation.bufferCm.toFixed(1)} cm buffer ={' '}
              <span className="font-semibold text-gray-900">
                {recommendation.targetLengthCm.toFixed(1)} cm
              </span>{' '}
              →{' '}
              {recommendation.isBelowRange ? (
                <span>
                  Smaller than {meta.shortLabel} range; check{' '}
                  <strong className="text-primary">Small / Kids</strong> or{' '}
                  <strong className="text-primary">EU</strong>.
                </span>
              ) : recommendation.isAboveRange ? (
                <span>
                  Exceeds {meta.shortLabel} range; closest is{' '}
                  <strong className="text-primary">
                    {recommendation.recommendedRow.sizeLabel}
                  </strong>.
                </span>
              ) : (
                <span>
                  Recommended:{' '}
                  <strong className="text-primary text-sm">
                    {recommendation.recommendedRow.sizeLabel}
                  </strong>{' '}
                  ({formatCmRange(recommendation.recommendedRow)})
                </span>
              )}
            </div>
            {onSelectSize && !recommendation.isBelowRange && (
              <button
                type="button"
                onClick={() => onSelectSize(recommendation.recommendedRow.sizeLabel)}
                className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#5E0018] cursor-pointer"
              >
                Select {recommendation.recommendedRow.sizeLabel.replace(/\s*\(.*?\)\s*/g, '')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sizing Table */}
      <div className="overflow-x-auto rounded-2xl border border-gray-200 shadow-xs">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-gray-900 text-white text-[11px] uppercase tracking-wider">
              <th className="py-3 px-4 font-bold">Size</th>
              <th className="py-3 px-4 font-bold">Foot Length (cm)</th>
              <th className="py-3 px-4 font-bold">Inches</th>
              <th className="py-3 px-4 font-bold">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 px-4 text-center text-xs text-gray-500">
                  No published sizes in this category yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const isRecommended =
                  recommendation &&
                  !recommendation.isBelowRange &&
                  recommendation.recommendedRow.sizeLabel === row.sizeLabel;
                const isSelected = sizeLabelsMatch(selectedSize, row.sizeLabel);

                return (
                  <tr
                    key={row.id ?? `${row.category}-${row.sizeLabel}`}
                    className={
                      isRecommended
                        ? 'bg-primary/10 font-semibold text-primary'
                        : isSelected
                          ? 'bg-amber-50 font-semibold text-gray-900'
                          : 'hover:bg-orange-50/40 text-gray-700 transition-colors'
                    }
                  >
                    <td className="py-2.5 px-4 font-bold text-gray-900 whitespace-nowrap">
                      <span className={isRecommended ? 'text-primary' : ''}>{row.sizeLabel}</span>
                      {isRecommended && (
                        <span className="ml-2 inline-block rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          Best Fit
                        </span>
                      )}
                      {!isRecommended && isSelected && (
                        <span className="ml-2 inline-block rounded-full bg-gray-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          Selected
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-gray-900 whitespace-nowrap">
                      {formatCmRange(row)}
                    </td>
                    <td className="py-2.5 px-4 text-gray-600 whitespace-nowrap">
                      {formatInchRange(row)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-gray-500">
                      {row.notes || '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
