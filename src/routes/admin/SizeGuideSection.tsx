import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { useSizeGuide } from '../../context/SizeGuideContext';
import {
  formatCmRange,
  formatInchRange,
  type SizeGuideEntry,
} from '../../constants/sizeGuide';
import { logAdminActivity } from '../../lib/securityService';
import { useAdminAccess } from './AdminAccessContext';
import { inputCls } from './adminTypes';
import { isSupabaseConfigured } from '../../lib/supabase';

interface SizeGuideSectionProps {
  showToast: (msg: string) => void;
}

export function SizeGuideSection({ showToast }: SizeGuideSectionProps) {
  const {
    entries,
    allCategories,
    tableReady,
    loadError,
    isLoading,
    reloadSizeGuides,
    addEntry,
    updateEntry,
    updateCategorySettings,
    deleteEntry,
    reorderEntry,
  } = useSizeGuide();
  const access = useAdminAccess();

  const [activeCategory, setActiveCategory] = useState<string>('men');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Published' | 'Hidden'>('All');

  // Category header / buffer editing state
  const [showCatEditor, setShowCatEditor] = useState(false);
  const [catLabelDraft, setCatLabelDraft] = useState('');
  const [catShortDraft, setCatShortDraft] = useState('');
  const [catSubtitleDraft, setCatSubtitleDraft] = useState('');
  const [catBufferDraft, setCatBufferDraft] = useState('0.5');
  const [catIsKidsDraft, setCatIsKidsDraft] = useState(false);
  const [catOrderDraft, setCatOrderDraft] = useState('1');
  const [isSavingCat, setIsSavingCat] = useState(false);

  // Add / Edit Row modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<SizeGuideEntry | null>(null);
  const [formCategoryChoice, setFormCategoryChoice] = useState<string>('men');
  const [formCustomCategory, setFormCustomCategory] = useState<string>('');
  const [formCustomLabel, setFormCustomLabel] = useState<string>('');
  const [formCustomShortLabel, setFormCustomShortLabel] = useState<string>('');
  const [formCustomBuffer, setFormCustomBuffer] = useState<string>('0.5');
  const [formCustomIsKids, setFormCustomIsKids] = useState<boolean>(false);
  const [formSizeLabel, setFormSizeLabel] = useState('');
  const [formMinCm, setFormMinCm] = useState('');
  const [formMaxCm, setFormMaxCm] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formDisplayOrder, setFormDisplayOrder] = useState('1');
  const [formIsActive, setFormIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const selectedCategoryId =
    activeCategory === 'all' || allCategories.some((c) => c.id === activeCategory)
      ? activeCategory
      : (allCategories[0]?.id ?? 'all');

  const activeCategoryMeta = useMemo(
    () => allCategories.find((c) => c.id === selectedCategoryId) ?? null,
    [allCategories, selectedCategoryId],
  );

  const handleSelectCategoryTab = (catId: string) => {
    setActiveCategory(catId);
    setShowCatEditor(false);
  };

  const handleToggleCatEditor = () => {
    if (!showCatEditor && activeCategoryMeta) {
      setCatLabelDraft(activeCategoryMeta.label);
      setCatShortDraft(activeCategoryMeta.shortLabel);
      setCatSubtitleDraft(activeCategoryMeta.subtitle);
      setCatBufferDraft(String(activeCategoryMeta.defaultBufferCm));
      setCatIsKidsDraft(activeCategoryMeta.isKids);
      setCatOrderDraft(String(activeCategoryMeta.categoryOrder ?? 1));
    }
    setShowCatEditor((v) => !v);
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      const matchCat = selectedCategoryId === 'all' || entry.category === selectedCategoryId;
      const matchSearch =
        !q ||
        entry.sizeLabel.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.categoryLabel.toLowerCase().includes(q);
      const matchStatus =
        statusFilter === 'All'
          ? true
          : statusFilter === 'Published'
          ? entry.isActive
          : !entry.isActive;
      return matchCat && matchSearch && matchStatus;
    });
  }, [entries, selectedCategoryId, search, statusFilter]);

  const activeCount = entries.filter((e) => e.isActive).length;

  const openAddModal = () => {
    const presetCat = selectedCategoryId !== 'all' ? selectedCategoryId : (allCategories[0]?.id ?? 'men');
    const siblingCount = entries.filter((e) => e.category === presetCat).length;
    setEditingEntry(null);
    setFormCategoryChoice(presetCat);
    setFormCustomCategory('');
    setFormCustomLabel('');
    setFormCustomShortLabel('');
    setFormCustomBuffer('0.5');
    setFormCustomIsKids(false);
    setFormSizeLabel('');
    setFormMinCm('');
    setFormMaxCm('');
    setFormNotes('');
    setFormDisplayOrder(String(siblingCount + 1));
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (entry: SizeGuideEntry) => {
    setEditingEntry(entry);
    setFormCategoryChoice(entry.category);
    setFormCustomCategory('');
    setFormSizeLabel(entry.sizeLabel);
    setFormMinCm(String(entry.minCm));
    setFormMaxCm(String(entry.maxCm));
    setFormNotes(entry.notes);
    setFormDisplayOrder(String(entry.displayOrder));
    setFormIsActive(entry.isActive);
    setIsModalOpen(true);
  };

  const handleSaveCategorySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCategoryMeta) return;
    const buffer = parseFloat(catBufferDraft);
    const order = parseInt(catOrderDraft, 10);
    if (!catLabelDraft.trim() || !catShortDraft.trim()) {
      showToast('Please provide both full and short category labels.');
      return;
    }
    if (!Number.isFinite(buffer) || buffer < 0 || buffer > 5) {
      showToast('Buffer must be between 0.0 and 5.0 cm.');
      return;
    }

    setIsSavingCat(true);
    const res = await updateCategorySettings(activeCategoryMeta.id, {
      categoryLabel: catLabelDraft.trim(),
      categoryShortLabel: catShortDraft.trim(),
      categorySubtitle: catSubtitleDraft.trim(),
      bufferCm: Math.round(buffer * 100) / 100,
      isKids: catIsKidsDraft,
      categoryOrder: Number.isFinite(order) && order > 0 ? order : 1,
    });
    setIsSavingCat(false);

    if (!res.ok) {
      showToast(res.error || 'Could not update category settings.');
      return;
    }
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'SIZE_GUIDE_MUTATION',
      entityType: 'size_guide',
      entityId: activeCategoryMeta.id,
      actionSummary: `Updated Size Guide category settings for ${catLabelDraft.trim()} (+${buffer.toFixed(1)} cm buffer)`,
    });
    showToast(`Saved settings for ${catShortDraft.trim()}.`);
    setShowCatEditor(false);
  };

  const handleSubmitRow = async (e: React.FormEvent) => {
    e.preventDefault();
    const minCm = parseFloat(formMinCm);
    const maxCm = parseFloat(formMaxCm || formMinCm);
    const displayOrder = parseInt(formDisplayOrder, 10);

    if (!formSizeLabel.trim()) {
      showToast('Please enter a size label (e.g. UK 8 or EU 21).');
      return;
    }
    if (!Number.isFinite(minCm) || minCm <= 0) {
      showToast('Minimum foot length (cm) must be greater than 0.');
      return;
    }
    if (!Number.isFinite(maxCm) || maxCm < minCm) {
      showToast('Maximum foot length (cm) must be equal to or greater than Minimum cm.');
      return;
    }

    let resolvedCategory = formCategoryChoice;
    let catLabel: string;
    let catShortLabel: string;
    let catSubtitle: string;
    let bufferCm: number;
    let isKids: boolean;
    let catOrder: number;

    if (formCategoryChoice === '__NEW__') {
      const slug = formCustomCategory
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');
      if (!slug || !formCustomLabel.trim()) {
        showToast('Please enter both a category key and display label for the new category.');
        return;
      }
      const parsedBuf = parseFloat(formCustomBuffer);
      resolvedCategory = slug;
      catLabel = formCustomLabel.trim();
      catShortLabel = formCustomShortLabel.trim() || catLabel;
      catSubtitle = '';
      bufferCm = Number.isFinite(parsedBuf) && parsedBuf >= 0 ? parsedBuf : 0.5;
      isKids = formCustomIsKids;
      catOrder = allCategories.length + 1;
    } else {
      const existingSibling = entries.find((item) => item.category === resolvedCategory);
      const meta = allCategories.find((c) => c.id === resolvedCategory);
      catLabel = existingSibling?.categoryLabel || meta?.label || resolvedCategory.toUpperCase();
      catShortLabel =
        existingSibling?.categoryShortLabel || meta?.shortLabel || catLabel;
      catSubtitle = existingSibling?.categorySubtitle || meta?.subtitle || '';
      bufferCm = existingSibling?.bufferCm ?? meta?.defaultBufferCm ?? 0.5;
      isKids = existingSibling?.isKids ?? meta?.isKids ?? false;
      catOrder = existingSibling?.categoryOrder ?? meta?.categoryOrder ?? 1;
    }

    setIsSaving(true);
    if (editingEntry) {
      const res = await updateEntry(editingEntry.id, {
        category: resolvedCategory,
        categoryLabel: catLabel,
        categoryShortLabel: catShortLabel,
        categorySubtitle: catSubtitle,
        bufferCm,
        isKids,
        sizeLabel: formSizeLabel.trim(),
        minCm: Math.round(minCm * 100) / 100,
        maxCm: Math.round(maxCm * 100) / 100,
        notes: formNotes.trim(),
        categoryOrder: catOrder,
        displayOrder: Number.isFinite(displayOrder) && displayOrder > 0 ? displayOrder : editingEntry.displayOrder,
        isActive: formIsActive,
      });
      setIsSaving(false);
      if (!res.ok) {
        showToast(res.error || 'Could not update size entry.');
        return;
      }
      logAdminActivity({
        actorEmail: access.member.email,
        actionType: 'SIZE_GUIDE_MUTATION',
        entityType: 'size_guide',
        entityId: editingEntry.id,
        actionSummary: `Updated Size Guide row: ${formSizeLabel.trim()} (${resolvedCategory})`,
      });
      showToast('Size guide row updated.');
    } else {
      const res = await addEntry({
        category: resolvedCategory,
        categoryLabel: catLabel,
        categoryShortLabel: catShortLabel,
        categorySubtitle: catSubtitle,
        bufferCm,
        isKids,
        sizeLabel: formSizeLabel.trim(),
        minCm: Math.round(minCm * 100) / 100,
        maxCm: Math.round(maxCm * 100) / 100,
        notes: formNotes.trim(),
        categoryOrder: catOrder,
        displayOrder: Number.isFinite(displayOrder) && displayOrder > 0 ? displayOrder : 1,
        isActive: formIsActive,
      });
      setIsSaving(false);
      if (!res.ok) {
        showToast(res.error || 'Could not add size entry.');
        return;
      }
      logAdminActivity({
        actorEmail: access.member.email,
        actionType: 'SIZE_GUIDE_MUTATION',
        entityType: 'size_guide',
        entityId: resolvedCategory,
        actionSummary: `Added Size Guide row: ${formSizeLabel.trim()} (${resolvedCategory}, ${minCm}–${maxCm} cm)`,
      });
      showToast(`Added ${formSizeLabel.trim()} to Size Guide.`);
      if (selectedCategoryId !== 'all') {
        setActiveCategory(resolvedCategory);
      }
    }
    setIsModalOpen(false);
  };

  const handleToggleActive = async (entry: SizeGuideEntry) => {
    const nextState = !entry.isActive;
    const res = await updateEntry(entry.id, { isActive: nextState });
    if (!res.ok) {
      showToast(res.error || 'Could not update visibility.');
      return;
    }
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'SIZE_GUIDE_MUTATION',
      entityType: 'size_guide',
      entityId: entry.id,
      actionSummary: `${nextState ? 'Published' : 'Hid'} size row "${entry.sizeLabel}" (${entry.category})`,
    });
    showToast(nextState ? `"${entry.sizeLabel}" is now live.` : `"${entry.sizeLabel}" hidden.`);
  };

  const handleDelete = async (entry: SizeGuideEntry) => {
    if (!window.confirm(`Delete size "${entry.sizeLabel}" from ${entry.categoryLabel || entry.category}?`)) {
      return;
    }
    const res = await deleteEntry(entry.id);
    if (!res.ok) {
      showToast(res.error || 'Could not delete size entry.');
      return;
    }
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'SIZE_GUIDE_MUTATION',
      entityType: 'size_guide',
      entityId: entry.id,
      actionSummary: `Deleted Size Guide row "${entry.sizeLabel}" (${entry.category})`,
    });
    showToast(`Deleted "${entry.sizeLabel}".`);
  };

  const previewMin = parseFloat(formMinCm);
  const previewMax = parseFloat(formMaxCm || formMinCm);
  const hasInchPreview = Number.isFinite(previewMin) && previewMin > 0 && Number.isFinite(previewMax) && previewMax >= previewMin;

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Migration / Table readiness alert */}
      {isSupabaseConfigured && tableReady === false && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-900 space-y-1">
            <p className="font-bold text-sm">Size Guide database table is not created yet</p>
            <p>
              Run{' '}
              <code className="px-1.5 py-0.5 bg-amber-100 rounded font-mono text-[11px]">
                supabase/migrations/20261205_05_size_guides.sql
              </code>{' '}
              in Supabase SQL Editor to create <code className="font-mono">public.size_guides</code>{' '}
              and seed all 40 default size rows. Until then, storefront pages show fallback values.
            </p>
            {loadError && <p className="text-[11px] text-amber-800/80">Error: {loadError}</p>}
          </div>
          <button
            type="button"
            onClick={() => void reloadSizeGuides()}
            className="px-3.5 py-2 rounded-xl bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 transition shrink-0 cursor-pointer"
          >
            Check Again
          </button>
        </div>
      )}

      {/* Summary & Primary Actions */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Icon name="ruler" className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900">Footwear Size &amp; Fit Chart</h2>
            <p className="text-xs text-gray-500">
              {activeCount} published of {entries.length} size rows across {allCategories.length} categories · Powers{' '}
              <Link to="/size-guide" className="text-primary font-semibold hover:underline">
                /size-guide
              </Link>
              , Product pages &amp; Profile Fit Finder
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/size-guide"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition"
          >
            <Icon name="share" className="w-3.5 h-3.5" />
            View Live Chart
          </Link>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-[#5E0018] text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Icon name="plus" className="w-4 h-4" />
            Add Size Row
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleSelectCategoryTab('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            selectedCategoryId === 'all'
              ? 'bg-gray-900 text-white shadow-xs'
              : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
          }`}
        >
          All Categories ({entries.length})
        </button>
        {allCategories.map((cat) => {
          const count = entries.filter((e) => e.category === cat.id).length;
          const isActive = selectedCategoryId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategoryTab(cat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                isActive
                  ? 'bg-gray-900 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              <span>{cat.shortLabel}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] ${
                  isActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Category Header & Buffer Settings Bar (when viewing one category) */}
      {activeCategoryMeta && (
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-gray-900">{activeCategoryMeta.label}</h3>
                <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                  Buffer: +{activeCategoryMeta.defaultBufferCm.toFixed(1)} cm ({activeCategoryMeta.isKids ? 'Kids growing room' : 'Adult comfort'})
                </span>
              </div>
              {activeCategoryMeta.subtitle && (
                <p className="text-xs text-gray-500 mt-1">{activeCategoryMeta.subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={handleToggleCatEditor}
              className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 shrink-0 cursor-pointer"
            >
              {showCatEditor ? 'Close Settings' : 'Edit Category & Buffer'}
            </button>
          </div>

          {showCatEditor && (
            <form
              onSubmit={handleSaveCategorySettings}
              className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Full Tab Label
                </label>
                <input
                  type="text"
                  value={catLabelDraft}
                  onChange={(e) => setCatLabelDraft(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Compact / Short Label
                </label>
                <input
                  type="text"
                  value={catShortDraft}
                  onChange={(e) => setCatShortDraft(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Comfort Buffer (cm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="5"
                  value={catBufferDraft}
                  onChange={(e) => setCatBufferDraft(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Tab Sort Order
                </label>
                <input
                  type="number"
                  min="1"
                  value={catOrderDraft}
                  onChange={(e) => setCatOrderDraft(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Category Subtitle / Fit Tip
                </label>
                <input
                  type="text"
                  value={catSubtitleDraft}
                  onChange={(e) => setCatSubtitleDraft(e.target.value)}
                  className={inputCls}
                  placeholder="Optional sizing guidance shown under the tab"
                />
              </div>
              <div className="flex items-end justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={catIsKidsDraft}
                    onChange={(e) => setCatIsKidsDraft(e.target.checked)}
                    className="rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  Kids Growing Room
                </label>
                <button
                  type="submit"
                  disabled={isSavingCat}
                  className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingCat ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Icon name="search" className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search size label (e.g. UK 9) or fit notes..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white"
          />
        </div>
        <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl shrink-0">
          {(['All', 'Published', 'Hidden'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                statusFilter === tab ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Size Guide Rows Table */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-xs text-gray-400">
          Loading footwear size charts...
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-3">
          <Icon name="ruler" className="w-8 h-8 text-gray-300 mx-auto" />
          <p className="text-sm font-semibold text-gray-700">No size entries match your filters</p>
          <p className="text-xs text-gray-400">Add a size row or clear your search filter.</p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold cursor-pointer"
          >
            <Icon name="plus" className="w-4 h-4" />
            Add Size Row
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto shadow-2xs">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500">
                <th className="py-3 px-4 font-bold">Order</th>
                <th className="py-3 px-4 font-bold">Size Label</th>
                {selectedCategoryId === 'all' && <th className="py-3 px-4 font-bold">Category</th>}
                <th className="py-3 px-4 font-bold">Foot Length (cm)</th>
                <th className="py-3 px-4 font-bold">Inches</th>
                <th className="py-3 px-4 font-bold">Fit Notes</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredEntries.map((entry, idx) => (
                <tr key={entry.id} className="hover:bg-gray-50/70 transition-colors">
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    {selectedCategoryId === 'all' ? (
                      <span className="font-mono text-gray-500">#{entry.displayOrder}</span>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void reorderEntry(entry.id, 'up')}
                          disabled={idx === 0}
                          title="Move up"
                          className="p-1 rounded hover:bg-gray-200 text-gray-500 disabled:opacity-30 cursor-pointer"
                        >
                          ▲
                        </button>
                        <span className="font-mono text-gray-400 w-4 text-center">{entry.displayOrder}</span>
                        <button
                          type="button"
                          onClick={() => void reorderEntry(entry.id, 'down')}
                          disabled={idx === filteredEntries.length - 1}
                          title="Move down"
                          className="p-1 rounded hover:bg-gray-200 text-gray-500 disabled:opacity-30 cursor-pointer"
                        >
                          ▼
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-4 font-bold text-gray-900 whitespace-nowrap">
                    {entry.sizeLabel}
                  </td>
                  {selectedCategoryId === 'all' && (
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-semibold text-[11px]">
                        {entry.categoryShortLabel || entry.category}
                      </span>
                    </td>
                  )}
                  <td className="py-2.5 px-4 font-semibold text-gray-900 whitespace-nowrap">
                    {formatCmRange(entry)}
                  </td>
                  <td className="py-2.5 px-4 text-gray-500 whitespace-nowrap">
                    {formatInchRange(entry)}
                  </td>
                  <td className="py-2.5 px-4 text-gray-500 max-w-xs truncate">
                    {entry.notes || '—'}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(entry)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        entry.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-gray-100 text-gray-500 border border-gray-200 hover:bg-gray-200'
                      }`}
                    >
                      {entry.isActive ? 'Published' : 'Hidden'}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(entry)}
                        title="Edit row"
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 cursor-pointer"
                      >
                        <Icon name="edit" className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(entry)}
                        title="Delete row"
                        className="p-1.5 rounded-lg border border-gray-200 text-red-500 hover:bg-red-50 cursor-pointer"
                      >
                        <Icon name="trash" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Size Row Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {editingEntry ? 'Edit Size Row' : 'Add Size Row'}
                </h3>
                <p className="text-xs text-gray-500">
                  Changes sync immediately to /size-guide, Product pages, and Profile Fit Finder.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRow} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Category</label>
                <select
                  value={formCategoryChoice}
                  onChange={(e) => setFormCategoryChoice(e.target.value)}
                  className={inputCls}
                >
                  {allCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                  {!editingEntry && <option value="__NEW__">+ Create new category tab...</option>}
                </select>
              </div>

              {formCategoryChoice === '__NEW__' && (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                        Category Slug Key *
                      </label>
                      <input
                        type="text"
                        value={formCustomCategory}
                        onChange={(e) => setFormCustomCategory(e.target.value)}
                        placeholder="e.g. women-heels"
                        className={inputCls}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                        Buffer (cm)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="5"
                        value={formCustomBuffer}
                        onChange={(e) => setFormCustomBuffer(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                        Full Label *
                      </label>
                      <input
                        type="text"
                        value={formCustomLabel}
                        onChange={(e) => setFormCustomLabel(e.target.value)}
                        placeholder="e.g. Women Heels (UK 3–8)"
                        className={inputCls}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                        Short Tab Label
                      </label>
                      <input
                        type="text"
                        value={formCustomShortLabel}
                        onChange={(e) => setFormCustomShortLabel(e.target.value)}
                        placeholder="e.g. Heels"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formCustomIsKids}
                      onChange={(e) => setFormCustomIsKids(e.target.checked)}
                      className="rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    Mark as kids growing room category
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Size Label *
                  </label>
                  <input
                    type="text"
                    value={formSizeLabel}
                    onChange={(e) => setFormSizeLabel(e.target.value)}
                    placeholder="e.g. UK 8 or UK 11 (Extended)"
                    className={inputCls}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formDisplayOrder}
                    onChange={(e) => setFormDisplayOrder(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Min Foot Length (cm) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={formMinCm}
                    onChange={(e) => setFormMinCm(e.target.value)}
                    placeholder="e.g. 26.0"
                    className={inputCls}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Max Foot Length (cm) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={formMaxCm}
                    onChange={(e) => setFormMaxCm(e.target.value)}
                    placeholder="e.g. 26.4"
                    className={inputCls}
                    required
                  />
                </div>
              </div>

              {hasInchPreview && (
                <p className="text-[11px] font-medium text-gray-600 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">
                  Auto-converted Inches:{' '}
                  <strong className="text-gray-900">
                    {formatInchRange({
                      category: formCategoryChoice,
                      sizeLabel: formSizeLabel,
                      minCm: previewMin,
                      maxCm: previewMax,
                    })}
                  </strong>
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Fit Notes (optional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="e.g. Extended women’s sizing"
                  className={inputCls}
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                Published on storefront Size &amp; Fit Guide
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-[#5E0018] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingEntry ? 'Save Changes' : 'Add Size Row'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
