import { useState, useMemo } from 'react';
import { Icon } from '../../components/ui/Icon';
import { useCategories } from '../../context/CategoryContext';
import { NAV_SECTIONS, type NavSection, type StoreCategoryItem } from '../../types/category';
import { logAdminActivity } from '../../lib/securityService';
import { useAdminAccess } from './AdminAccessContext';
import { inputCls } from './adminTypes';
import { isSupabaseConfigured } from '../../lib/supabase';

interface CategoriesSectionProps {
  showToast: (msg: string) => void;
}

export function CategoriesSection({ showToast }: CategoriesSectionProps) {
  const {
    categories,
    tableReady,
    loadError,
    isLoading,
    reloadCategories,
    addCategory,
    updateCategory,
    deleteCategory,
    getSectionGroups,
  } = useCategories();
  const access = useAdminAccess();

  const [activeSection, setActiveSection] = useState<NavSection>('men');
  const [search, setSearch] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StoreCategoryItem | null>(null);
  const [formSection, setFormSection] = useState<NavSection>('men');
  const [formGroupChoice, setFormGroupChoice] = useState<string>('');
  const [formCustomGroup, setFormCustomGroup] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const sectionGroups = useMemo(
    () => getSectionGroups(activeSection, true),
    [getSectionGroups, activeSection]
  );

  const groupsForFormSection = useMemo(
    () => getSectionGroups(formSection, true),
    [getSectionGroups, formSection]
  );

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sectionGroups;
    return sectionGroups
      .map((g) => {
        const groupMatch = g.groupName.toLowerCase().includes(q);
        const items = groupMatch
          ? g.items
          : g.items.filter((i) => i.name.toLowerCase().includes(q));
        return { ...g, items };
      })
      .filter((g) => g.items.length > 0);
  }, [sectionGroups, search]);

  const openAddModal = (presetSection: NavSection = activeSection, presetGroup?: string) => {
    const groups = getSectionGroups(presetSection, true);
    const defaultGroup = presetGroup || groups[0]?.groupName || '__NEW__';
    setEditingItem(null);
    setFormSection(presetSection);
    setFormGroupChoice(defaultGroup);
    setFormCustomGroup('');
    setFormName('');
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: StoreCategoryItem) => {
    setEditingItem(item);
    setFormSection(item.section);
    setFormGroupChoice(item.groupName);
    setFormCustomGroup('');
    setFormName(item.name);
    setFormIsActive(item.isActive);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedGroup =
      formGroupChoice === '__NEW__' ? formCustomGroup.trim() : formGroupChoice.trim();
    const cleanName = formName.trim();

    if (!resolvedGroup || !cleanName) {
      showToast('Please enter both a category group and a subcategory name.');
      return;
    }

    setIsSaving(true);
    if (editingItem) {
      const targetGroups = getSectionGroups(formSection, true);
      const matchedGroup = targetGroups.find(
        (g) => g.groupName.toLowerCase() === resolvedGroup.toLowerCase()
      );
      const nextGroupOrder =
        matchedGroup?.groupOrder ??
        (targetGroups.length > 0 ? Math.max(...targetGroups.map((g) => g.groupOrder)) + 1 : 1);

      const res = await updateCategory(editingItem.id, {
        section: formSection,
        groupName: resolvedGroup,
        name: cleanName,
        groupOrder:
          editingItem.groupName.toLowerCase() === resolvedGroup.toLowerCase() &&
          editingItem.section === formSection
            ? editingItem.groupOrder
            : nextGroupOrder,
        isActive: formIsActive,
      });

      setIsSaving(false);
      if (!res.ok) {
        showToast(res.error || 'Could not update category.');
        return;
      }

      logAdminActivity({
        actorEmail: access.member.email,
        actionType: 'CATEGORY_MUTATION',
        entityType: 'category',
        entityId: editingItem.id,
        actionSummary: `Updated navbar item "${resolvedGroup} → ${cleanName}" (${formSection})`,
      });
      showToast(`Updated "${cleanName}".`);
      setIsModalOpen(false);
      setEditingItem(null);
      return;
    }

    const targetGroups = getSectionGroups(formSection, true);
    const existingGroup = targetGroups.find(
      (g) => g.groupName.toLowerCase() === resolvedGroup.toLowerCase()
    );
    const groupOrder = existingGroup
      ? existingGroup.groupOrder
      : targetGroups.length > 0
      ? Math.max(...targetGroups.map((g) => g.groupOrder)) + 1
      : 1;
    const displayOrder = existingGroup
      ? existingGroup.items.length > 0
        ? Math.max(...existingGroup.items.map((i) => i.displayOrder)) + 1
        : 1
      : 1;

    const res = await addCategory({
      section: formSection,
      groupName: existingGroup ? existingGroup.groupName : resolvedGroup,
      name: cleanName,
      groupOrder,
      displayOrder,
      isActive: formIsActive,
    });

    setIsSaving(false);
    if (!res.ok) {
      showToast(res.error || 'Could not add category.');
      return;
    }

    setActiveSection(formSection);
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'CATEGORY_MUTATION',
      entityType: 'category',
      actionSummary: `Added navbar item "${resolvedGroup} → ${cleanName}" under ${formSection}`,
    });
    showToast(`Added "${cleanName}" to ${resolvedGroup}.`);
    setIsModalOpen(false);
  };

  const handleToggleActive = async (item: StoreCategoryItem) => {
    const res = await updateCategory(item.id, { isActive: !item.isActive });
    if (!res.ok) {
      showToast(res.error || 'Could not update visibility.');
      return;
    }
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'CATEGORY_MUTATION',
      entityType: 'category',
      entityId: item.id,
      actionSummary: `${!item.isActive ? 'Published' : 'Hid'} "${item.groupName} → ${item.name}"`,
    });
    showToast(!item.isActive ? `Shown "${item.name}" in navbar.` : `Hidden "${item.name}" from navbar.`);
  };

  const handleDelete = async (item: StoreCategoryItem) => {
    if (!confirm(`Delete "${item.name}" from ${item.groupName}?`)) return;
    const res = await deleteCategory(item.id);
    if (!res.ok) {
      showToast(res.error || 'Could not delete item.');
      return;
    }
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'CATEGORY_MUTATION',
      entityType: 'category',
      entityId: item.id,
      actionSummary: `Deleted "${item.groupName} → ${item.name}" (${item.section})`,
      status: 'WARNING',
    });
    showToast(`Deleted "${item.name}".`);
  };

  const handleMoveItem = async (items: StoreCategoryItem[], idx: number, dir: 'up' | 'down') => {
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const a = items[idx];
    const b = items[targetIdx];
    const orderA = b.displayOrder === a.displayOrder ? targetIdx + 1 : b.displayOrder;
    const orderB = b.displayOrder === a.displayOrder ? idx + 1 : a.displayOrder;

    const [r1, r2] = await Promise.all([
      updateCategory(a.id, { displayOrder: orderA }),
      updateCategory(b.id, { displayOrder: orderB }),
    ]);
    if (!r1.ok || !r2.ok) {
      showToast('Could not save new order.');
      return;
    }
    showToast('Subcategory order updated.');
  };

  const activeMeta = NAV_SECTIONS.find((s) => s.id === activeSection)!;

  return (
    <div className="space-y-6 max-w-6xl font-sans pb-16">
      {tableReady === false && isSupabaseConfigured && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-800 space-y-1.5">
          <p className="font-bold text-red-900">
            Database setup needed: `categories` table not found
          </p>
          <p>
            The storefront is currently showing built-in defaults. Run{' '}
            <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded">
              supabase/migrations/20261205_02_categories.sql
            </code>{' '}
            in your Supabase Dashboard → SQL Editor to save changes to the database.
          </p>
          <button
            type="button"
            onClick={() => void reloadCategories()}
            className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-bold hover:bg-red-800 transition cursor-pointer"
          >
            Check Again
          </button>
        </div>
      )}

      {loadError && tableReady !== false && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
          Database warning: {loadError}
        </div>
      )}

      {/* Top Header */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-gray-900">Navbar Categories &amp; Subcategories</h2>
            <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-0.5 rounded-full">
              {categories.filter((c) => c.isActive).length} Live / {categories.length} Total
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Controls the hover mega-menu in the top Navbar, collection filters, and product category choices.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddModal(activeSection)}
          disabled={isSupabaseConfigured && tableReady === false}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-[#5E0018] text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Icon name="plus" className="w-4 h-4" />
          <span>Add Category / Subcategory</span>
        </button>
      </div>

      {/* Section Tabs + Search */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {NAV_SECTIONS.map((sec) => {
            const count = categories.filter((c) => c.section === sec.id && c.isActive).length;
            const selected = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selected
                    ? 'bg-gray-900 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <span>{sec.adminLabel}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    selected ? 'bg-white/20 text-white' : 'bg-white text-gray-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[220px]">
          <Icon name="search" className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search in ${activeMeta.navLabel}...`}
            className="w-full border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {/* Group Cards Grid */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400">
          Loading categories from Supabase...
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-gray-700">
            No categories found in {activeMeta.adminLabel}
          </p>
          <button
            type="button"
            onClick={() => openAddModal(activeSection)}
            disabled={isSupabaseConfigured && tableReady === false}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] transition cursor-pointer disabled:opacity-50"
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
            <span>Add First Category</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGroups.map((group) => (
            <div
              key={group.groupName}
              className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden flex flex-col"
            >
              <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">{group.groupName}</h3>
                  <p className="text-[11px] text-gray-400">
                    {group.items.filter((i) => i.isActive).length} of {group.items.length} visible
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddModal(activeSection, group.groupName)}
                  disabled={isSupabaseConfigured && tableReady === false}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-[11px] font-bold text-primary hover:bg-primary/5 transition cursor-pointer disabled:opacity-50"
                >
                  + Add item
                </button>
              </div>

              <ul className="divide-y divide-gray-100 flex-1">
                {group.items.map((item, idx) => (
                  <li
                    key={item.id}
                    className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                      item.isActive ? '' : 'bg-gray-50/70 opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[10px] text-gray-400 w-5">
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-gray-800 truncate">{item.name}</span>
                      {!item.isActive && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-amber-100 text-amber-800">
                          Hidden
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!search.trim() && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleMoveItem(group.items, idx, 'up')}
                            disabled={idx === 0 || (isSupabaseConfigured && tableReady === false)}
                            title="Move up"
                            className="px-1.5 py-1 rounded border border-gray-200 text-[11px] font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMoveItem(group.items, idx, 'down')}
                            disabled={
                              idx === group.items.length - 1 ||
                              (isSupabaseConfigured && tableReady === false)
                            }
                            title="Move down"
                            className="px-1.5 py-1 rounded border border-gray-200 text-[11px] font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                          >
                            ↓
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(item)}
                        disabled={isSupabaseConfigured && tableReady === false}
                        className="px-2 py-1 rounded border border-gray-200 text-[11px] font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer disabled:opacity-50"
                      >
                        {item.isActive ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        disabled={isSupabaseConfigured && tableReady === false}
                        className="px-2 py-1 rounded border border-gray-200 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        disabled={isSupabaseConfigured && tableReady === false}
                        title="Delete"
                        className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                      >
                        <Icon name="trash" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl border border-gray-200 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {editingItem ? 'Edit Category Item' : 'Add Category / Subcategory'}
                </h3>
                <p className="text-xs text-gray-400">
                  Updates the Navbar mega-menu &amp; collection filters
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
                <label htmlFor="cat-section" className="block text-xs font-semibold text-gray-700 mb-1">
                  Navbar Section *
                </label>
                <select
                  id="cat-section"
                  value={formSection}
                  onChange={(e) => {
                    const nextSec = e.target.value as NavSection;
                    setFormSection(nextSec);
                    const nextGroups = getSectionGroups(nextSec, true);
                    setFormGroupChoice(nextGroups[0]?.groupName || '__NEW__');
                  }}
                  className={inputCls + ' cursor-pointer'}
                >
                  {NAV_SECTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.adminLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cat-group" className="block text-xs font-semibold text-gray-700 mb-1">
                  Category Group (Mega-Menu Column) *
                </label>
                <select
                  id="cat-group"
                  value={formGroupChoice}
                  onChange={(e) => setFormGroupChoice(e.target.value)}
                  className={inputCls + ' cursor-pointer'}
                >
                  {groupsForFormSection.map((g) => (
                    <option key={g.groupName} value={g.groupName}>
                      {g.groupName}
                    </option>
                  ))}
                  <option value="__NEW__">+ Create new group...</option>
                </select>
              </div>

              {formGroupChoice === '__NEW__' && (
                <div>
                  <label htmlFor="cat-custom-group" className="block text-xs font-semibold text-gray-700 mb-1">
                    New Group Name *
                  </label>
                  <input
                    id="cat-custom-group"
                    type="text"
                    required
                    value={formCustomGroup}
                    onChange={(e) => setFormCustomGroup(e.target.value)}
                    placeholder="e.g. Sports & Outdoor"
                    className={inputCls}
                  />
                </div>
              )}

              <div>
                <label htmlFor="cat-name" className="block text-xs font-semibold text-gray-700 mb-1">
                  Subcategory / Item Name *
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Loafers"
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
                  Visible in Navbar hover menu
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
                  {isSaving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
