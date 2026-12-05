/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import {
  DEFAULT_STORE_CATEGORIES,
  mapProductCategoryToNavSection,
  type NavSection,
  type NewCategoryInput,
  type StoreCategoryItem,
} from '../types/category';
import {
  getCategoriesFromSupabase,
  createCategoryInSupabase,
  updateCategoryInSupabase,
  deleteCategoryFromSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';
import { getSubcategoriesForCategory } from '../constants/taxonomy';

const STORAGE_KEY = 'craftyoursole_store_categories';

export interface CategoryGroup {
  groupName: string;
  groupOrder: number;
  items: StoreCategoryItem[];
}

interface CategoryContextType {
  categories: StoreCategoryItem[];
  activeCategories: StoreCategoryItem[];
  tableReady: boolean | null;
  loadError: string | null;
  isLoading: boolean;
  reloadCategories: () => Promise<void>;
  addCategory: (input: NewCategoryInput) => Promise<{ ok: boolean; error?: string }>;
  updateCategory: (id: string, updates: Partial<NewCategoryInput>) => Promise<{ ok: boolean; error?: string }>;
  deleteCategory: (id: string) => Promise<{ ok: boolean; error?: string }>;
  getSectionGroups: (section: NavSection, includeInactive?: boolean) => CategoryGroup[];
  getGroupedSubcategoriesForProductCategory: (categoryName: string) => { groupName: string; items: string[] }[];
}

const CategoryContext = createContext<CategoryContextType | undefined>(undefined);

function readCachedCategories(): StoreCategoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as StoreCategoryItem[];
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_STORE_CATEGORIES;
}

function writeCachedCategories(items: StoreCategoryItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function sortCategoryItems(items: StoreCategoryItem[]): StoreCategoryItem[] {
  return [...items].sort(
    (a, b) =>
      a.section.localeCompare(b.section) ||
      a.groupOrder - b.groupOrder ||
      a.displayOrder - b.displayOrder ||
      a.name.localeCompare(b.name)
  );
}

export function CategoryProvider({ children }: { children: ReactNode }) {
  const [categories, setCategories] = useState<StoreCategoryItem[]>(() =>
    isSupabaseConfigured ? readCachedCategories() : readCachedCategories()
  );
  const [tableReady, setTableReady] = useState<boolean | null>(isSupabaseConfigured ? null : true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  const applyRemoteResult = useCallback(
    (res: Awaited<ReturnType<typeof getCategoriesFromSupabase>>) => {
      setTableReady(res.tableReady);
      if (res.tableReady && !res.error) {
        if (res.items.length > 0) {
          const sorted = sortCategoryItems(res.items);
          setCategories(sorted);
          writeCachedCategories(sorted);
        } else {
          setCategories([]);
          writeCachedCategories([]);
        }
        setLoadError(null);
      } else {
        setLoadError(res.error || null);
      }
      setIsLoading(false);
    },
    []
  );

  const reloadCategories = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setCategories(readCachedCategories());
      setTableReady(true);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const res = await getCategoriesFromSupabase(true);
    applyRemoteResult(res);
  }, [applyRemoteResult]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    getCategoriesFromSupabase(true).then((res) => {
      if (mounted) applyRemoteResult(res);
    });
    return () => {
      mounted = false;
    };
  }, [applyRemoteResult]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );

  const addCategory = useCallback(
    async (input: NewCategoryInput): Promise<{ ok: boolean; error?: string }> => {
      const cleanGroup = input.groupName.trim();
      const cleanName = input.name.trim();
      if (!cleanGroup || !cleanName) {
        return { ok: false, error: 'Category group and name are required.' };
      }

      if (isSupabaseConfigured) {
        if (tableReady === false) {
          return {
            ok: false,
            error: 'Run supabase/migrations/20261205_02_categories.sql in Supabase first.',
          };
        }
        const res = await createCategoryInSupabase({
          ...input,
          groupName: cleanGroup,
          name: cleanName,
        });
        if (!res.item) {
          return { ok: false, error: res.error || 'Unable to add category.' };
        }
        const next = sortCategoryItems([...categories, res.item]);
        setCategories(next);
        writeCachedCategories(next);
        return { ok: true };
      }

      const now = new Date().toISOString();
      const localItem: StoreCategoryItem = {
        id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        section: input.section,
        groupName: cleanGroup,
        name: cleanName,
        groupOrder: input.groupOrder ?? 1,
        displayOrder: input.displayOrder ?? 1,
        isActive: input.isActive ?? true,
        createdAt: now,
        updatedAt: now,
      };
      const next = sortCategoryItems([...categories, localItem]);
      setCategories(next);
      writeCachedCategories(next);
      return { ok: true };
    },
    [categories, tableReady]
  );

  const updateCategory = useCallback(
    async (
      id: string,
      updates: Partial<NewCategoryInput>
    ): Promise<{ ok: boolean; error?: string }> => {
      if (isSupabaseConfigured) {
        const res = await updateCategoryInSupabase(id, updates);
        if (!res.item) {
          return { ok: false, error: res.error || 'Unable to update category.' };
        }
        const next = sortCategoryItems(
          categories.map((c) => (c.id === id ? res.item! : c))
        );
        setCategories(next);
        writeCachedCategories(next);
        return { ok: true };
      }

      const next = sortCategoryItems(
        categories.map((c) =>
          c.id === id
            ? {
                ...c,
                ...(updates.section !== undefined ? { section: updates.section } : {}),
                ...(updates.groupName !== undefined ? { groupName: updates.groupName.trim() } : {}),
                ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
                ...(updates.groupOrder !== undefined ? { groupOrder: updates.groupOrder } : {}),
                ...(updates.displayOrder !== undefined ? { displayOrder: updates.displayOrder } : {}),
                ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );
      setCategories(next);
      writeCachedCategories(next);
      return { ok: true };
    },
    [categories]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      if (isSupabaseConfigured) {
        const res = await deleteCategoryFromSupabase(id);
        if (!res.ok) {
          return { ok: false, error: res.error || 'Unable to delete category.' };
        }
      }
      const next = categories.filter((c) => c.id !== id);
      setCategories(next);
      writeCachedCategories(next);
      return { ok: true };
    },
    [categories]
  );

  const getSectionGroups = useCallback(
    (section: NavSection, includeInactive = false): CategoryGroup[] => {
      const source = includeInactive ? categories : activeCategories;
      const filtered = source.filter((c) => c.section === section);
      const groupMap = new Map<string, CategoryGroup>();

      for (const item of filtered) {
        const existing = groupMap.get(item.groupName);
        if (existing) {
          existing.items.push(item);
          if (item.groupOrder < existing.groupOrder) {
            existing.groupOrder = item.groupOrder;
          }
        } else {
          groupMap.set(item.groupName, {
            groupName: item.groupName,
            groupOrder: item.groupOrder,
            items: [item],
          });
        }
      }

      return Array.from(groupMap.values())
        .map((g) => ({
          ...g,
          items: [...g.items].sort(
            (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)
          ),
        }))
        .sort((a, b) => a.groupOrder - b.groupOrder || a.groupName.localeCompare(b.groupName));
    },
    [categories, activeCategories]
  );

  const getGroupedSubcategoriesForProductCategory = useCallback(
    (categoryName: string): { groupName: string; items: string[] }[] => {
      const section = mapProductCategoryToNavSection(categoryName);
      if (section) {
        const groups = getSectionGroups(section, false);
        if (groups.length > 0) {
          return groups.map((g) => ({
            groupName: g.groupName,
            items: g.items.map((i) => i.name),
          }));
        }
      }
      const fallback = getSubcategoriesForCategory(categoryName);
      return fallback.length > 0 ? [{ groupName: categoryName, items: fallback }] : [];
    },
    [getSectionGroups]
  );

  return (
    <CategoryContext.Provider
      value={{
        categories,
        activeCategories,
        tableReady,
        loadError,
        isLoading,
        reloadCategories,
        addCategory,
        updateCategory,
        deleteCategory,
        getSectionGroups,
        getGroupedSubcategoriesForProductCategory,
      }}
    >
      {children}
    </CategoryContext.Provider>
  );
}

export function useCategories(): CategoryContextType {
  const ctx = useContext(CategoryContext);
  if (!ctx) {
    throw new Error('useCategories must be used within a CategoryProvider');
  }
  return ctx;
}
