import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import {
  getFaqsFromSupabase,
  createFaqInSupabase,
  updateFaqInSupabase,
  deleteFaqFromSupabase,
  isSupabaseConfigured,
} from '../../lib/supabase';
import { FAQ_CATEGORIES, type FaqItem } from '../../types/faq';
import { logAdminActivity } from '../../lib/securityService';
import { useAdminAccess } from './AdminAccessContext';
import { inputCls } from './adminTypes';

interface FaqsSectionProps {
  showToast: (msg: string) => void;
}

const LOCAL_FAQS_KEY = 'craftyoursole_faqs';

function readLocalFaqs(): FaqItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_FAQS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FaqItem[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFaqs(items: FaqItem[]): void {
  try {
    localStorage.setItem(LOCAL_FAQS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function FaqsSection({ showToast }: FaqsSectionProps) {
  const access = useAdminAccess();
  const [faqs, setFaqs] = useState<FaqItem[]>(() => (isSupabaseConfigured ? [] : readLocalFaqs()));
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [tableReady, setTableReady] = useState<boolean | null>(isSupabaseConfigured ? null : true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Published' | 'Hidden'>('All');

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [formQuestion, setFormQuestion] = useState('');
  const [formAnswer, setFormAnswer] = useState('');
  const [formCategory, setFormCategory] = useState<string>('General');
  const [formIsActive, setFormIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const applyLoadResult = useCallback((res: Awaited<ReturnType<typeof getFaqsFromSupabase>>) => {
    setTableReady(res.tableReady);
    if (res.tableReady) {
      setFaqs(res.items);
      setLoadError(res.error || null);
    } else {
      setLoadError(res.error || null);
    }
    setLoading(false);
  }, []);

  const loadFaqs = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setFaqs(readLocalFaqs());
      setTableReady(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await getFaqsFromSupabase(true);
    applyLoadResult(res);
  }, [applyLoadResult]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    getFaqsFromSupabase(true).then((res) => {
      if (mounted) applyLoadResult(res);
    });
    return () => {
      mounted = false;
    };
  }, [applyLoadResult]);

  const categoriesInUse = useMemo(() => {
    const set = new Set<string>(FAQ_CATEGORIES);
    faqs.forEach((f) => {
      if (f.category) set.add(f.category);
    });
    return Array.from(set);
  }, [faqs]);

  const filteredFaqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return faqs.filter((item) => {
      const matchSearch =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      const matchCategory = categoryFilter === 'All' || item.category === categoryFilter;
      const matchStatus =
        statusFilter === 'All'
          ? true
          : statusFilter === 'Published'
          ? item.isActive
          : !item.isActive;
      return matchSearch && matchCategory && matchStatus;
    });
  }, [faqs, search, categoryFilter, statusFilter]);

  const openAddModal = () => {
    setEditingFaq(null);
    setFormQuestion('');
    setFormAnswer('');
    setFormCategory('General');
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: FaqItem) => {
    setEditingFaq(item);
    setFormQuestion(item.question);
    setFormAnswer(item.answer);
    setFormCategory(item.category || 'General');
    setFormIsActive(item.isActive);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = formQuestion.trim();
    const answer = formAnswer.trim();
    if (!question || !answer) return;

    if (isSupabaseConfigured && tableReady === false) {
      showToast('Please run supabase/migrations/20261205_01_faqs.sql in Supabase first.');
      return;
    }

    setIsSaving(true);

    if (editingFaq) {
      if (isSupabaseConfigured) {
        const res = await updateFaqInSupabase(editingFaq.id, {
          question,
          answer,
          category: formCategory,
          isActive: formIsActive,
        });
        if (!res.item) {
          setIsSaving(false);
          showToast(res.error ? `Could not update FAQ: ${res.error}` : 'Could not update FAQ.');
          return;
        }
        setFaqs((prev) => prev.map((f) => (f.id === editingFaq.id ? res.item! : f)));
      } else {
        const updatedList = faqs.map((f) =>
          f.id === editingFaq.id
            ? {
                ...f,
                question,
                answer,
                category: formCategory,
                isActive: formIsActive,
                updatedAt: new Date().toISOString(),
              }
            : f
        );
        setFaqs(updatedList);
        writeLocalFaqs(updatedList);
      }

      logAdminActivity({
        actorEmail: access.member.email,
        actionType: 'FAQ_MUTATION',
        entityType: 'faq',
        entityId: editingFaq.id,
        actionSummary: `Updated FAQ: "${question.slice(0, 80)}"`,
        details: { category: formCategory, isActive: formIsActive },
      });
      showToast('FAQ updated.');
    } else {
      const nextOrder =
        faqs.length > 0 ? Math.max(...faqs.map((f) => f.displayOrder)) + 1 : 1;

      if (isSupabaseConfigured) {
        const res = await createFaqInSupabase({
          question,
          answer,
          category: formCategory,
          displayOrder: nextOrder,
          isActive: formIsActive,
        });
        if (!res.item) {
          setIsSaving(false);
          showToast(res.error ? `Could not create FAQ: ${res.error}` : 'Could not create FAQ.');
          return;
        }
        setFaqs((prev) => [...prev, res.item!]);
        logAdminActivity({
          actorEmail: access.member.email,
          actionType: 'FAQ_MUTATION',
          entityType: 'faq',
          entityId: res.item.id,
          actionSummary: `Added FAQ: "${question.slice(0, 80)}"`,
          details: { category: formCategory, isActive: formIsActive },
        });
      } else {
        const now = new Date().toISOString();
        const created: FaqItem = {
          id: `faq-${Date.now()}`,
          question,
          answer,
          category: formCategory,
          displayOrder: nextOrder,
          isActive: formIsActive,
          createdAt: now,
          updatedAt: now,
        };
        const updatedList = [...faqs, created];
        setFaqs(updatedList);
        writeLocalFaqs(updatedList);
      }
      showToast('FAQ added and saved.');
    }

    setIsSaving(false);
    setIsModalOpen(false);
    setEditingFaq(null);
  };

  const handleToggleActive = async (item: FaqItem) => {
    const next = !item.isActive;
    if (isSupabaseConfigured) {
      const res = await updateFaqInSupabase(item.id, { isActive: next });
      if (!res.item) {
        showToast(res.error ? `Could not update status: ${res.error}` : 'Could not update status.');
        return;
      }
      setFaqs((prev) => prev.map((f) => (f.id === item.id ? res.item! : f)));
    } else {
      const updated = faqs.map((f) => (f.id === item.id ? { ...f, isActive: next } : f));
      setFaqs(updated);
      writeLocalFaqs(updated);
    }

    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'FAQ_MUTATION',
      entityType: 'faq',
      entityId: item.id,
      actionSummary: `${next ? 'Published' : 'Hid'} FAQ: "${item.question.slice(0, 80)}"`,
    });
    showToast(next ? 'FAQ published to storefront.' : 'FAQ hidden from storefront.');
  };

  const handleDelete = async (item: FaqItem) => {
    if (!confirm(`Delete FAQ "${item.question}"? This cannot be undone.`)) return;
    if (isSupabaseConfigured) {
      const res = await deleteFaqFromSupabase(item.id);
      if (!res.ok) {
        showToast(res.error ? `Could not delete FAQ: ${res.error}` : 'Could not delete FAQ.');
        return;
      }
      setFaqs((prev) => prev.filter((f) => f.id !== item.id));
    } else {
      const updated = faqs.filter((f) => f.id !== item.id);
      setFaqs(updated);
      writeLocalFaqs(updated);
    }

    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'FAQ_MUTATION',
      entityType: 'faq',
      entityId: item.id,
      actionSummary: `Deleted FAQ: "${item.question.slice(0, 80)}"`,
      status: 'WARNING',
    });
    showToast('FAQ deleted.');
  };

  const handleMove = async (indexInAll: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? indexInAll - 1 : indexInAll + 1;
    if (targetIdx < 0 || targetIdx >= faqs.length) return;

    const current = faqs[indexInAll];
    const swapWith = faqs[targetIdx];

    const newOrderA = swapWith.displayOrder === current.displayOrder ? targetIdx + 1 : swapWith.displayOrder;
    const newOrderB = swapWith.displayOrder === current.displayOrder ? indexInAll + 1 : current.displayOrder;

    const reordered = [...faqs];
    reordered[indexInAll] = { ...swapWith, displayOrder: newOrderB };
    reordered[targetIdx] = { ...current, displayOrder: newOrderA };
    setFaqs(reordered);

    if (isSupabaseConfigured) {
      const [r1, r2] = await Promise.all([
        updateFaqInSupabase(current.id, { displayOrder: newOrderA }),
        updateFaqInSupabase(swapWith.id, { displayOrder: newOrderB }),
      ]);
      if (r1.error || r2.error) {
        showToast('Could not save new FAQ order.');
        void loadFaqs();
        return;
      }
    } else {
      writeLocalFaqs(reordered);
    }
    showToast('FAQ order updated.');
  };

  const isFiltered = Boolean(search.trim()) || categoryFilter !== 'All' || statusFilter !== 'All';
  const publishedCount = faqs.filter((f) => f.isActive).length;

  return (
    <div className="space-y-6 max-w-6xl font-sans pb-16">
      {tableReady === false && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-800 space-y-1">
          <p className="font-bold text-red-900">Database setup needed: `faqs` table not found</p>
          <p>
            Run the SQL migration{' '}
            <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded">
              supabase/migrations/20261205_01_faqs.sql
            </code>{' '}
            in your Supabase Dashboard → SQL Editor, then click Refresh.
          </p>
          <div>
            <button
              type="button"
              onClick={() => void loadFaqs()}
              className="mt-1 px-3 py-1.5 rounded-lg bg-red-700 text-white font-bold hover:bg-red-800 transition cursor-pointer"
            >
              Check Again
            </button>
          </div>
        </div>
      )}

      {loadError && tableReady !== false && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
          Could not refresh FAQs from database: {loadError}
        </div>
      )}

      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-gray-900">Storefront FAQs</h2>
            <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-0.5 rounded-full">
              {publishedCount} Live / {faqs.length} Total
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Add and manage customer questions &amp; answers displayed on{' '}
            <Link to="/faqs" target="_blank" className="text-primary font-semibold hover:underline">
              /faqs
            </Link>
            .
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/faqs"
            target="_blank"
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold transition"
          >
            Preview /faqs ↗
          </Link>
          <button
            type="button"
            onClick={openAddModal}
            disabled={isSupabaseConfigured && tableReady === false}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-[#5E0018] text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <Icon name="plus" className="w-4 h-4" />
            <span>Add FAQ</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Icon name="search" className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions or answers..."
            className="w-full border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-700 bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          <option value="All">All Categories</option>
          {categoriesInUse.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Published' | 'Hidden')}
          className="border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-700 bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          <option value="All">All Statuses</option>
          <option value="Published">Published Only</option>
          <option value="Hidden">Hidden Only</option>
        </select>
      </div>

      {/* FAQ List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400">
            Loading FAQs from Supabase...
          </div>
        ) : filteredFaqs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-gray-700">
              {faqs.length === 0 ? 'No FAQs added yet' : 'No FAQs match your filters'}
            </p>
            <p className="text-xs text-gray-400 max-w-md mx-auto">
              {faqs.length === 0
                ? 'Click "Add FAQ" to publish your first question and answer to the customer FAQ page.'
                : 'Try clearing your search query or switching filters.'}
            </p>
            {faqs.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                disabled={isSupabaseConfigured && tableReady === false}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] transition cursor-pointer disabled:opacity-50"
              >
                <Icon name="plus" className="w-3.5 h-3.5" />
                <span>Add First FAQ</span>
              </button>
            )}
          </div>
        ) : (
          filteredFaqs.map((item, idx) => {
            const indexInAll = faqs.findIndex((f) => f.id === item.id);
            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border p-5 shadow-xs transition ${
                  item.isActive ? 'border-gray-200' : 'border-gray-200 bg-gray-50/70 opacity-80'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono font-bold text-gray-400">
                        #{idx + 1}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-gray-100 text-gray-700">
                        {item.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          item.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.isActive ? 'Published' : 'Hidden'}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-gray-900">{item.question}</h3>
                    <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                      {item.answer}
                    </p>
                  </div>

                  {/* Row Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    {!isFiltered && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleMove(indexInAll, 'up')}
                          disabled={indexInAll === 0}
                          title="Move up"
                          className="px-2 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMove(indexInAll, 'down')}
                          disabled={indexInAll === faqs.length - 1}
                          title="Move down"
                          className="px-2 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                        >
                          ↓
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(item)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                        item.isActive
                          ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {item.isActive ? 'Hide' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      title="Delete FAQ"
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition cursor-pointer"
                    >
                      <Icon name="trash" className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-gray-200 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {editingFaq ? 'Edit FAQ' : 'Add New FAQ'}
                </h3>
                <p className="text-xs text-gray-400">
                  Saved directly to the Supabase `faqs` table
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-7 h-7 rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 flex items-center justify-center font-bold text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="faq-category" className="block text-xs font-semibold text-gray-700 mb-1">
                  Category
                </label>
                <select
                  id="faq-category"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className={inputCls + ' cursor-pointer'}
                >
                  {categoriesInUse.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="faq-question" className="block text-xs font-semibold text-gray-700 mb-1">
                  Question *
                </label>
                <input
                  id="faq-question"
                  type="text"
                  required
                  value={formQuestion}
                  onChange={(e) => setFormQuestion(e.target.value)}
                  placeholder="e.g. How do I pick the right UK shoe size?"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="faq-answer" className="block text-xs font-semibold text-gray-700 mb-1">
                  Answer *
                </label>
                <textarea
                  id="faq-answer"
                  required
                  rows={5}
                  value={formAnswer}
                  onChange={(e) => setFormAnswer(e.target.value)}
                  placeholder="Write a clear, helpful answer for shoppers..."
                  className={inputCls}
                />
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="rounded text-primary focus:ring-primary w-4 h-4"
                />
                <span className="text-xs font-medium text-gray-700">
                  Publish on storefront `/faqs` page immediately
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-primary hover:bg-[#5E0018] text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingFaq ? 'Save Changes' : 'Save FAQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
