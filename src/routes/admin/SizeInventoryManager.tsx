import { useMemo, useState } from 'react';
import { useSizeGuide } from '../../context/SizeGuideContext';
import type { ProductGender } from '../../types/product';
import { ALL_ADMIN_SIZES } from './adminTypes';

interface SizeInventoryManagerProps {
  gender: ProductGender;
  selectedSizes: string[];
  onChangeSelectedSizes: (sizes: string[]) => void;
  sizeStocks: Record<string, number>;
  onChangeStock: (size: string, stock: number) => void;
  onApplyStockToAll: (stock: number) => void;
  onBulkMergeStocks?: (updates: Record<string, number>) => void;
  onRenameSize?: (oldSize: string, newSize: string) => void;
}

function matchesGenderCategory(gender: ProductGender, categoryId: string): boolean {
  const id = categoryId.toLowerCase();
  if (gender === 'Men') return id === 'men';
  if (gender === 'Women') return id === 'women' || id === 'youth';
  if (gender === 'Kids') return id === 'kids' || id === 'youth' || id === 'eu';
  return id === 'men' || id === 'women';
}

export function SizeInventoryManager({
  gender,
  selectedSizes,
  onChangeSelectedSizes,
  sizeStocks,
  onChangeStock,
  onApplyStockToAll,
  onBulkMergeStocks,
  onRenameSize,
}: SizeInventoryManagerProps) {
  const { categories: sizeGuideCategories, rowsByCategory } = useSizeGuide();

  const [activeGroupTab, setActiveGroupTab] = useState<string>('all');
  const [customSizes, setCustomSizes] = useState<string[]>([]);
  const [newSizeLabel, setNewSizeLabel] = useState('');
  const [newSizeStock, setNewSizeStock] = useState('15');
  const [batchStockInput, setBatchStockInput] = useState('20');
  const [editingSize, setEditingSize] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Dynamic size presets powered directly by Size Guide categories (+ Standard UK 1-12)
  const guidePresets = useMemo(
    () =>
      sizeGuideCategories
        .map((cat) => {
          const rows = rowsByCategory[cat.id] ?? [];
          const sizes = rows.map((r) => r.sizeLabel).filter(Boolean);
          return {
            id: cat.id,
            label: cat.shortLabel || cat.label,
            sizes,
            isRecommended: matchesGenderCategory(gender, cat.id),
          };
        })
        .filter((p) => p.sizes.length > 0),
    [sizeGuideCategories, rowsByCategory, gender]
  );

  // Deduplicated master pool preserving Size Guide order, UK 1-12 defaults, custom & selected sizes
  const masterSizePool = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const push = (sz: string) => {
      const clean = sz.trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      list.push(clean);
    };

    ALL_ADMIN_SIZES.forEach(push);
    guidePresets.forEach((p) => p.sizes.forEach(push));
    customSizes.forEach(push);
    selectedSizes.forEach(push);
    return list;
  }, [guidePresets, customSizes, selectedSizes]);

  const displayedSizes = useMemo(() => {
    if (activeGroupTab === 'selected') {
      return masterSizePool.filter((sz) => selectedSizes.includes(sz));
    }
    if (activeGroupTab === 'uk-standard') {
      return [...ALL_ADMIN_SIZES];
    }
    if (activeGroupTab !== 'all') {
      const preset = guidePresets.find((p) => p.id === activeGroupTab);
      if (preset) return preset.sizes;
    }
    return masterSizePool;
  }, [activeGroupTab, masterSizePool, selectedSizes, guidePresets]);

  const applyPreset = (presetSizes: readonly string[], tabId?: string) => {
    const unique = [...new Set(presetSizes.map((s) => s.trim()).filter(Boolean))];
    onChangeSelectedSizes(unique);
    const additions: Record<string, number> = {};
    unique.forEach((sz) => {
      if (sizeStocks[sz] === undefined || sizeStocks[sz] === 0) {
        additions[sz] = 15;
      }
    });
    if (Object.keys(additions).length > 0) {
      if (onBulkMergeStocks) {
        onBulkMergeStocks(additions);
      } else {
        Object.entries(additions).forEach(([sz, qty]) => onChangeStock(sz, qty));
      }
    }
    if (tabId) {
      setActiveGroupTab(tabId);
    }
  };

  const toggleSize = (size: string) => {
    if (selectedSizes.includes(size)) {
      onChangeSelectedSizes(selectedSizes.filter((s) => s !== size));
    } else {
      onChangeSelectedSizes([...selectedSizes, size]);
      if (sizeStocks[size] === undefined) {
        onChangeStock(size, 15);
      }
    }
  };

  const handleAddCustomSize = () => {
    const trimmed = newSizeLabel.trim();
    if (!trimmed) return;
    const stockVal = Math.max(0, Number(newSizeStock) || 0);
    setCustomSizes((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    if (!selectedSizes.includes(trimmed)) {
      onChangeSelectedSizes([...selectedSizes, trimmed]);
    }
    onChangeStock(trimmed, stockVal);
    setNewSizeLabel('');
  };

  const startRename = (size: string) => {
    setEditingSize(size);
    setRenameDraft(size);
  };

  const commitRename = (oldSize: string) => {
    const nextSize = renameDraft.trim();
    setEditingSize(null);
    if (!nextSize || nextSize === oldSize) return;

    setCustomSizes((prev) => {
      const filtered = prev.filter((s) => s !== oldSize);
      return filtered.includes(nextSize) ? filtered : [...filtered, nextSize];
    });

    if (onRenameSize) {
      onRenameSize(oldSize, nextSize);
    } else {
      const nextSelected = selectedSizes.map((s) => (s === oldSize ? nextSize : s));
      onChangeSelectedSizes([...new Set(nextSelected)]);
      onChangeStock(nextSize, sizeStocks[oldSize] ?? 15);
    }
  };

  const totalPairs = selectedSizes.reduce(
    (sum, sz) => sum + Math.max(0, Number(sizeStocks[sz]) || 0),
    0
  );

  return (
    <div className="space-y-3.5">
      {/* Quick Presets Synced with Admin Size Guide */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-gray-400 font-semibold mr-1">Size Guide Presets:</span>
          {guidePresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.sizes, preset.id)}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer border ${
                preset.isRecommended
                  ? 'bg-primary/10 border-primary/30 text-primary hover:bg-primary/15'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {preset.label} ({preset.sizes.length})
            </button>
          ))}
          <button
            type="button"
            onClick={() => applyPreset(ALL_ADMIN_SIZES, 'uk-standard')}
            className="px-2.5 py-1 rounded-lg font-semibold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition cursor-pointer"
          >
            UK 1–12
          </button>
        </div>

        {/* View Tabs + Batch Stock Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => setActiveGroupTab('all')}
              className={`px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                activeGroupTab === 'all'
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              All ({masterSizePool.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveGroupTab('selected')}
              className={`px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                activeGroupTab === 'selected'
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Selected ({selectedSizes.length})
            </button>
            {guidePresets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActiveGroupTab(p.id)}
                className={`px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                  activeGroupTab === p.id
                    ? 'bg-gray-900 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="number"
              min={0}
              value={batchStockInput}
              onChange={(e) => setBatchStockInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onApplyStockToAll(Math.max(0, Number(batchStockInput) || 0));
                }
              }}
              aria-label="Pairs for all active sizes"
              className="w-14 text-center rounded-md border border-gray-200 bg-white py-1 text-xs font-bold text-gray-900"
            />
            <button
              type="button"
              onClick={() => onApplyStockToAll(Math.max(0, Number(batchStockInput) || 0))}
              className="text-primary hover:underline font-bold cursor-pointer"
            >
              Apply to selected
            </button>
            <span className="text-gray-300">•</span>
            <button
              type="button"
              onClick={() => onChangeSelectedSizes([])}
              className="text-gray-400 hover:text-red-500 transition cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Editable Size Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
        {displayedSizes.map((sz) => {
          const isSelected = selectedSizes.includes(sz);
          const stock = sizeStocks[sz] ?? 0;
          const isRenaming = editingSize === sz;

          return (
            <div
              key={sz}
              className={`rounded-xl border p-2 transition-all ${
                isSelected
                  ? 'bg-white border-primary/40 shadow-2xs ring-1 ring-primary/20'
                  : 'bg-gray-50/70 border-gray-200 opacity-65 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                {isRenaming ? (
                  <div className="flex items-center gap-1 w-full">
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitRename(sz);
                        } else if (e.key === 'Escape') {
                          setEditingSize(null);
                        }
                      }}
                      autoFocus
                      className="w-full rounded border border-primary/50 bg-white px-1.5 py-0.5 text-xs font-bold text-gray-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(sz)}
                      title="Save size name"
                      className="text-[11px] font-bold text-primary hover:text-[#5E0018] cursor-pointer px-1"
                    >
                      ✓
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleSize(sz)}
                      className="flex items-center gap-1.5 cursor-pointer text-left min-w-0 flex-1"
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        tabIndex={-1}
                        className="w-3.5 h-3.5 shrink-0 rounded text-primary focus:ring-primary cursor-pointer accent-primary"
                      />
                      <span
                        title={sz}
                        className={`text-xs font-bold truncate ${
                          isSelected ? 'text-gray-900' : 'text-gray-500'
                        }`}
                      >
                        {sz}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startRename(sz)}
                      title="Rename size label"
                      className="text-[10px] text-gray-400 hover:text-primary cursor-pointer px-1 shrink-0"
                    >
                      ✎
                    </button>
                  </>
                )}
              </div>

              <div className="mt-1">
                <label className="block text-[10px] text-gray-400 mb-0.5 font-medium">Pairs:</label>
                <input
                  type="number"
                  min={0}
                  disabled={!isSelected}
                  value={isSelected ? stock : ''}
                  placeholder={isSelected ? '0' : '—'}
                  onChange={(e) => onChangeStock(sz, Math.max(0, Number(e.target.value) || 0))}
                  className={`w-full text-center rounded-md py-1 text-xs font-bold transition ${
                    isSelected
                      ? 'bg-gray-50 border border-gray-200 text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary focus:bg-white'
                      : 'bg-gray-100 border border-transparent text-gray-400 cursor-not-allowed'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Custom Size Inline Row */}
      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/60 p-2.5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wider">
          + Custom Size:
        </span>
        <input
          type="text"
          value={newSizeLabel}
          onChange={(e) => setNewSizeLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustomSize();
            }
          }}
          placeholder="e.g. UK 13, EU 42, Free Size"
          className="flex-1 min-w-[160px] rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
        />
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-gray-500">Pairs:</span>
          <input
            type="number"
            min={0}
            value={newSizeStock}
            onChange={(e) => setNewSizeStock(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomSize();
              }
            }}
            className="w-16 text-center rounded-lg border border-gray-200 bg-white py-1.5 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <button
          type="button"
          onClick={handleAddCustomSize}
          disabled={!newSizeLabel.trim()}
          className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-primary disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed"
        >
          Add Size
        </button>
      </div>

      {/* Summary & Active Pills */}
      <div className="space-y-1.5 pt-1">
        <p className="text-[11px] text-gray-500">
          Selected: <strong className="text-gray-800">{selectedSizes.length} sizes active</strong> ·{' '}
          <strong className="text-gray-800">{totalPairs} total pairs</strong> · Synced with Size Guide categories &amp; editable inline.
        </p>
        {selectedSizes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selectedSizes.map((sz) => (
              <span
                key={sz}
                className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700"
              >
                <span>{sz}</span>
                <span className="text-gray-400">({sizeStocks[sz] ?? 0})</span>
                <button
                  type="button"
                  onClick={() => toggleSize(sz)}
                  title={`Remove ${sz}`}
                  className="text-gray-400 hover:text-red-600 cursor-pointer ml-0.5"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
