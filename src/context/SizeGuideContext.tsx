/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import {
  DEFAULT_SIZE_GUIDE_ENTRIES,
  buildSizeGuideData,
  sortSizeGuideEntries,
  type NewSizeGuideEntryInput,
  type SizeGuideCategoryMeta,
  type SizeGuideCategorySettingsInput,
  type SizeGuideEntry,
  type SizeGuideRow,
} from '../constants/sizeGuide';
import {
  getSizeGuidesFromSupabase,
  createSizeGuideEntryInSupabase,
  updateSizeGuideEntryInSupabase,
  updateSizeGuideCategoryMetaInSupabase,
  deleteSizeGuideEntryFromSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';

const STORAGE_KEY = 'craftyoursole_size_guides';

interface SizeGuideContextType {
  entries: SizeGuideEntry[];
  categories: SizeGuideCategoryMeta[];
  rowsByCategory: Record<string, SizeGuideRow[]>;
  allCategories: SizeGuideCategoryMeta[];
  allRowsByCategory: Record<string, SizeGuideRow[]>;
  tableReady: boolean | null;
  loadError: string | null;
  isLoading: boolean;
  reloadSizeGuides: () => Promise<void>;
  addEntry: (input: NewSizeGuideEntryInput) => Promise<{ ok: boolean; error?: string }>;
  updateEntry: (id: string, updates: Partial<NewSizeGuideEntryInput>) => Promise<{ ok: boolean; error?: string }>;
  updateCategorySettings: (
    category: string,
    settings: SizeGuideCategorySettingsInput
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteEntry: (id: string) => Promise<{ ok: boolean; error?: string }>;
  reorderEntry: (id: string, direction: 'up' | 'down') => Promise<void>;
}

const SizeGuideContext = createContext<SizeGuideContextType | undefined>(undefined);

function readCachedEntries(): SizeGuideEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sortSizeGuideEntries(parsed as SizeGuideEntry[]);
      }
    }
  } catch {
    // ignore storage errors
  }
  return sortSizeGuideEntries(DEFAULT_SIZE_GUIDE_ENTRIES);
}

function writeCachedEntries(items: SizeGuideEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function SizeGuideProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<SizeGuideEntry[]>(() => readCachedEntries());
  const [tableReady, setTableReady] = useState<boolean | null>(isSupabaseConfigured ? null : true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  const applyRemoteResult = useCallback(
    (res: Awaited<ReturnType<typeof getSizeGuidesFromSupabase>>) => {
      setTableReady(res.tableReady);
      if (res.tableReady && !res.error) {
        const sorted = sortSizeGuideEntries(res.items);
        if (sorted.length > 0) {
          setEntries(sorted);
          writeCachedEntries(sorted);
        } else {
          setEntries([]);
          writeCachedEntries([]);
        }
        setLoadError(null);
      } else {
        setLoadError(res.error || null);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadSizeGuides = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setEntries(readCachedEntries());
      setTableReady(true);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const res = await getSizeGuidesFromSupabase(true);
    applyRemoteResult(res);
  }, [applyRemoteResult]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    getSizeGuidesFromSupabase(true).then((res) => {
      if (mounted) applyRemoteResult(res);
    });

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) {
        setEntries(readCachedEntries());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      mounted = false;
      window.removeEventListener('storage', handleStorage);
    };
  }, [applyRemoteResult]);

  const addEntry = useCallback(
    async (input: NewSizeGuideEntryInput): Promise<{ ok: boolean; error?: string }> => {
      if (isSupabaseConfigured) {
        const res = await createSizeGuideEntryInSupabase(input);
        if (!res.item) {
          return { ok: false, error: res.error || 'Could not save size row.' };
        }
        setEntries((prev) => {
          const next = sortSizeGuideEntries([...prev, res.item!]);
          writeCachedEntries(next);
          return next;
        });
        setTableReady(true);
        return { ok: true };
      }

      const now = new Date().toISOString();
      const localItem: SizeGuideEntry = {
        id: `local-${Date.now()}`,
        category: input.category.trim().toLowerCase(),
        categoryLabel: input.categoryLabel.trim(),
        categoryShortLabel: input.categoryShortLabel.trim(),
        categorySubtitle: input.categorySubtitle.trim(),
        bufferCm: input.bufferCm,
        isKids: input.isKids,
        sizeLabel: input.sizeLabel.trim(),
        minCm: input.minCm,
        maxCm: input.maxCm,
        notes: (input.notes ?? '').trim(),
        categoryOrder: input.categoryOrder ?? 1,
        displayOrder: input.displayOrder ?? 1,
        isActive: input.isActive ?? true,
        createdAt: now,
        updatedAt: now,
      };
      setEntries((prev) => {
        const next = sortSizeGuideEntries([...prev, localItem]);
        writeCachedEntries(next);
        return next;
      });
      return { ok: true };
    },
    [],
  );

  const updateEntry = useCallback(
    async (id: string, updates: Partial<NewSizeGuideEntryInput>): Promise<{ ok: boolean; error?: string }> => {
      if (isSupabaseConfigured) {
        const res = await updateSizeGuideEntryInSupabase(id, updates);
        if (!res.item) {
          return { ok: false, error: res.error || 'Could not update size row.' };
        }
        setEntries((prev) => {
          const next = sortSizeGuideEntries(prev.map((row) => (row.id === id ? res.item! : row)));
          writeCachedEntries(next);
          return next;
        });
        return { ok: true };
      }

      const now = new Date().toISOString();
      setEntries((prev) => {
        const next = sortSizeGuideEntries(
          prev.map((row) =>
            row.id === id
              ? {
                  ...row,
                  category: updates.category !== undefined ? updates.category.trim().toLowerCase() : row.category,
                  categoryLabel: updates.categoryLabel !== undefined ? updates.categoryLabel.trim() : row.categoryLabel,
                  categoryShortLabel: updates.categoryShortLabel !== undefined ? updates.categoryShortLabel.trim() : row.categoryShortLabel,
                  categorySubtitle: updates.categorySubtitle !== undefined ? updates.categorySubtitle.trim() : row.categorySubtitle,
                  bufferCm: updates.bufferCm ?? row.bufferCm,
                  isKids: updates.isKids ?? row.isKids,
                  sizeLabel: updates.sizeLabel !== undefined ? updates.sizeLabel.trim() : row.sizeLabel,
                  minCm: updates.minCm ?? row.minCm,
                  maxCm: updates.maxCm ?? row.maxCm,
                  notes: updates.notes !== undefined ? updates.notes.trim() : row.notes,
                  categoryOrder: updates.categoryOrder ?? row.categoryOrder,
                  displayOrder: updates.displayOrder ?? row.displayOrder,
                  isActive: updates.isActive ?? row.isActive,
                  updatedAt: now,
                }
              : row,
          ),
        );
        writeCachedEntries(next);
        return next;
      });
      return { ok: true };
    },
    [],
  );

  const updateCategorySettings = useCallback(
    async (category: string, settings: SizeGuideCategorySettingsInput): Promise<{ ok: boolean; error?: string }> => {
      const normalized = category.trim().toLowerCase();
      if (isSupabaseConfigured) {
        const res = await updateSizeGuideCategoryMetaInSupabase(normalized, settings);
        if (!res.ok) {
          return { ok: false, error: res.error || 'Could not update category settings.' };
        }
      }

      const now = new Date().toISOString();
      setEntries((prev) => {
        const next = sortSizeGuideEntries(
          prev.map((row) =>
            row.category === normalized
              ? {
                  ...row,
                  categoryLabel: settings.categoryLabel.trim(),
                  categoryShortLabel: settings.categoryShortLabel.trim(),
                  categorySubtitle: settings.categorySubtitle.trim(),
                  bufferCm: settings.bufferCm,
                  isKids: settings.isKids,
                  categoryOrder: settings.categoryOrder,
                  updatedAt: now,
                }
              : row,
          ),
        );
        writeCachedEntries(next);
        return next;
      });
      return { ok: true };
    },
    [],
  );

  const deleteEntry = useCallback(async (id: string): Promise<{ ok: boolean; error?: string }> => {
    if (isSupabaseConfigured) {
      const res = await deleteSizeGuideEntryFromSupabase(id);
      if (!res.ok) {
        return { ok: false, error: res.error || 'Could not delete size row.' };
      }
    }
    setEntries((prev) => {
      const next = prev.filter((row) => row.id !== id);
      writeCachedEntries(next);
      return next;
    });
    return { ok: true };
  }, []);

  const reorderEntry = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      const current = entries.find((e) => e.id === id);
      if (!current) return;
      const siblings = sortSizeGuideEntries(entries.filter((e) => e.category === current.category));
      const idx = siblings.findIndex((e) => e.id === id);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= siblings.length) return;

      const swapWith = siblings[targetIdx];
      const orderA = current.displayOrder;
      const orderB = swapWith.displayOrder === orderA
        ? (direction === 'up' ? orderA - 1 : orderA + 1)
        : swapWith.displayOrder;

      await Promise.all([
        updateEntry(current.id, { displayOrder: orderB }),
        updateEntry(swapWith.id, { displayOrder: orderA }),
      ]);
    },
    [entries, updateEntry],
  );

  const { categories, rowsByCategory } = useMemo(() => buildSizeGuideData(entries, false), [entries]);
  const { categories: allCategories, rowsByCategory: allRowsByCategory } = useMemo(
    () => buildSizeGuideData(entries, true),
    [entries],
  );

  return (
    <SizeGuideContext.Provider
      value={{
        entries,
        categories,
        rowsByCategory,
        allCategories,
        allRowsByCategory,
        tableReady,
        loadError,
        isLoading,
        reloadSizeGuides,
        addEntry,
        updateEntry,
        updateCategorySettings,
        deleteEntry,
        reorderEntry,
      }}
    >
      {children}
    </SizeGuideContext.Provider>
  );
}

export function useSizeGuide(): SizeGuideContextType {
  const ctx = useContext(SizeGuideContext);
  if (!ctx) {
    throw new Error('useSizeGuide must be used within a SizeGuideProvider');
  }
  return ctx;
}
