/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  getHeroSlidesFromSupabase,
  saveHeroSlideToSupabase,
  deleteHeroSlideFromSupabase,
  checkHeroSlidesPageColumn,
  getGenderCardsFromSupabase,
  saveGenderCardsToSupabase,
  getMenCategoryCardsFromSupabase,
  saveMenCategoryCardsToSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';
import {
  DEFAULT_HERO_SLIDES,
  HERO_PAGES,
  getDefaultSlidesForPage,
} from '../constants/heroPages';
import {
  DEFAULT_GENDER_CARDS,
  normalizeGenderCards,
  type GenderCardId,
  type GenderCategoryCard,
} from '../constants/genderCards';
import {
  DEFAULT_MEN_CATEGORY_CARDS,
  normalizeMenCategoryCards,
  type MenCategoryCardId,
  type CuratedMenCategoryCard,
} from '../constants/menCategoryCards';

export interface HeroSlide {
  id: string;
  /** Which storefront page this slide belongs to (see HERO_PAGES). Missing = 'home'. */
  page?: string;
  isFullBanner?: boolean;
  scriptText?: string;
  title?: string;
  subtitle?: string;
  ctaText?: string;
  to: string;
  img: string;
  imgWebp?: string;
  mobileImg?: string;
  mobileImgWebp?: string;
  alt: string;
  isActive?: boolean;
}

export { DEFAULT_HERO_SLIDES, DEFAULT_GENDER_CARDS, DEFAULT_MEN_CATEGORY_CARDS };
export type { GenderCardId, GenderCategoryCard, MenCategoryCardId, CuratedMenCategoryCard };

const STORAGE_KEY = 'craftyoursole_hero_slides_v1';
const GENDER_CARDS_STORAGE_KEY = 'craftyoursole_gender_cards_v1';
const MEN_CARDS_STORAGE_KEY = 'craftyoursole_men_category_cards_v1';

const pageOf = (s: HeroSlide) => s.page || 'home';

/**
 * Tag legacy slides with a page and make sure every page has slides: a page
 * with nothing saved gets its factory defaults.
 */
function normalizeSlides(list: HeroSlide[]): HeroSlide[] {
  const tagged = list.map((s) => ({ ...s, page: pageOf(s) }));
  const covered = new Set(tagged.map((s) => s.page));
  const missing = HERO_PAGES.filter((p) => !covered.has(p.id)).flatMap((p) => getDefaultSlidesForPage(p.id));
  return [...tagged, ...missing];
}

interface HeroContextType {
  /** Every slide on every page. */
  slides: HeroSlide[];
  /** Live homepage slides (kept for the homepage carousel). */
  activeSlides: HeroSlide[];
  getPageSlides: (page: string) => HeroSlide[];
  /** Live slides for a page, or that page's defaults when none are live. */
  getActivePageSlides: (page: string) => HeroSlide[];
  addSlide: (input: Omit<HeroSlide, 'id'>) => HeroSlide;
  updateSlide: (id: string, updates: Partial<HeroSlide>) => void;
  deleteSlide: (id: string) => void;
  moveSlide: (page: string, index: number, direction: 'up' | 'down') => void;
  toggleSlideActive: (id: string) => void;
  resetPage: (page: string) => void;
  /** Homepage Men's / Women's / Kids' collection cards. */
  genderCards: GenderCategoryCard[];
  updateGenderCard: (id: GenderCardId, updates: Partial<GenderCategoryCard>) => void;
  resetGenderCards: () => void;
  /** Men page "Footwear for Men" curated category cards. */
  menCategoryCards: CuratedMenCategoryCard[];
  updateMenCategoryCard: (id: MenCategoryCardId, updates: Partial<CuratedMenCategoryCard>) => void;
  resetMenCategoryCards: () => void;
  /**
   * false when the database is missing the `page` column (SQL script not run
   * yet): only homepage banners can be saved until then. null = not checked.
   */
  pageColumnReady: boolean | null;
}

const HeroContext = createContext<HeroContextType | undefined>(undefined);

export function HeroProvider({ children }: { children: React.ReactNode }) {
  const [slides, setSlides] = useState<HeroSlide[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeSlides(parsed);
        }
      }
    } catch (e) {
      console.warn('Failed to load hero slides from localStorage', e);
    }
    return DEFAULT_HERO_SLIDES;
  });
  const [pageColumnReady, setPageColumnReady] = useState<boolean | null>(null);
  const [genderCards, setGenderCards] = useState<GenderCategoryCard[]>(() => {
    try {
      const stored = localStorage.getItem(GENDER_CARDS_STORAGE_KEY);
      if (stored) {
        return normalizeGenderCards(JSON.parse(stored));
      }
    } catch (e) {
      console.warn('Failed to load gender cards from localStorage', e);
    }
    return DEFAULT_GENDER_CARDS;
  });

  const genderCardsRef = useRef(genderCards);
  useEffect(() => {
    genderCardsRef.current = genderCards;
    try {
      localStorage.setItem(GENDER_CARDS_STORAGE_KEY, JSON.stringify(genderCards));
    } catch (e) {
      console.warn('Failed to save gender cards to localStorage', e);
    }
  }, [genderCards]);

  const [menCategoryCards, setMenCategoryCards] = useState<CuratedMenCategoryCard[]>(() => {
    try {
      const stored = localStorage.getItem(MEN_CARDS_STORAGE_KEY);
      if (stored) {
        return normalizeMenCategoryCards(JSON.parse(stored));
      }
    } catch (e) {
      console.warn('Failed to load men category cards from localStorage', e);
    }
    return DEFAULT_MEN_CATEGORY_CARDS;
  });

  const menCategoryCardsRef = useRef(menCategoryCards);
  useEffect(() => {
    menCategoryCardsRef.current = menCategoryCards;
    try {
      localStorage.setItem(MEN_CARDS_STORAGE_KEY, JSON.stringify(menCategoryCards));
    } catch (e) {
      console.warn('Failed to save men category cards to localStorage', e);
    }
  }, [menCategoryCards]);

  const slidesRef = useRef(slides);
  useEffect(() => {
    slidesRef.current = slides;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slides));
    } catch (e) {
      console.warn('Failed to save hero slides to localStorage', e);
    }
  }, [slides]);

  // Sync from Supabase on mount: pages that have saved rows use them, the rest keep defaults.
  useEffect(() => {
    let mounted = true;
    if (isSupabaseConfigured) {
      getHeroSlidesFromSupabase()
        .then((remoteSlides) => {
          if (!mounted || remoteSlides.length === 0) return;
          setSlides(normalizeSlides(remoteSlides));
        })
        .catch((err) => {
          console.warn('[HeroContext] Supabase hero slides sync skipped:', err);
        });
      checkHeroSlidesPageColumn()
        .then((ok) => mounted && setPageColumnReady(ok))
        .catch(() => {});
      getGenderCardsFromSupabase()
        .then((remoteCards) => {
          if (mounted && remoteCards) {
            setGenderCards(remoteCards);
          }
        })
        .catch((err) => {
          console.warn('[HeroContext] Supabase gender cards sync skipped:', err);
        });
      getMenCategoryCardsFromSupabase()
        .then((remoteCards) => {
          if (mounted && remoteCards) {
            setMenCategoryCards(remoteCards);
          }
        })
        .catch((err) => {
          console.warn('[HeroContext] Supabase men category cards sync skipped:', err);
        });
    }
    return () => {
      mounted = false;
    };
  }, []);

  const commit = useCallback((next: HeroSlide[], changedPages: string[], deletedIds: string[] = []) => {
    slidesRef.current = next;
    setSlides(next);
    if (!isSupabaseConfigured) return;
    deletedIds.forEach((id) => {
      deleteHeroSlideFromSupabase(id).catch(() => {});
    });
    // Save the whole page so its order and any untouched default slides persist together.
    new Set(changedPages).forEach((page) => {
      next
        .filter((s) => pageOf(s) === page)
        .forEach((slide, idx) => {
          saveHeroSlideToSupabase(slide, idx + 1).then((ok) => {
            if (!ok) console.warn(`[HeroContext] Could not save hero slide "${slide.id}" (${page}).`);
          });
        });
    });
  }, []);

  const getPageSlides = useCallback(
    (page: string) => slides.filter((s) => pageOf(s) === page),
    [slides]
  );

  const getActivePageSlides = useCallback(
    (page: string) => {
      const live = slides.filter((s) => pageOf(s) === page && s.isActive !== false);
      return live.length > 0 ? live : getDefaultSlidesForPage(page);
    },
    [slides]
  );

  const activeSlides = useMemo(() => getActivePageSlides('home'), [getActivePageSlides]);

  const addSlide = useCallback(
    (input: Omit<HeroSlide, 'id'>): HeroSlide => {
      const newSlide: HeroSlide = {
        ...input,
        page: input.page || 'home',
        id: `hero-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        isActive: input.isActive ?? true,
      };
      commit([...slidesRef.current, newSlide], [newSlide.page!]);
      return newSlide;
    },
    [commit]
  );

  const updateSlide = useCallback(
    (id: string, updates: Partial<HeroSlide>) => {
      const target = slidesRef.current.find((s) => s.id === id);
      if (!target) return;
      const next = slidesRef.current.map((s) => (s.id === id ? { ...s, ...updates } : s));
      commit(next, [pageOf(target)]);
    },
    [commit]
  );

  const deleteSlide = useCallback(
    (id: string) => {
      const target = slidesRef.current.find((s) => s.id === id);
      if (!target) return;
      commit(
        slidesRef.current.filter((s) => s.id !== id),
        [pageOf(target)],
        [id]
      );
    },
    [commit]
  );

  const moveSlide = useCallback(
    (page: string, index: number, direction: 'up' | 'down') => {
      const all = slidesRef.current;
      const pageSlides = all.filter((s) => pageOf(s) === page);
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= pageSlides.length) return;
      const reordered = [...pageSlides];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIndex, 0, moved);
      commit([...all.filter((s) => pageOf(s) !== page), ...reordered], [page]);
    },
    [commit]
  );

  const toggleSlideActive = useCallback(
    (id: string) => {
      const target = slidesRef.current.find((s) => s.id === id);
      if (target) updateSlide(id, { isActive: target.isActive === false });
    },
    [updateSlide]
  );

  const resetPage = useCallback(
    (page: string) => {
      const all = slidesRef.current;
      const removed = all.filter((s) => pageOf(s) === page).map((s) => s.id);
      setSlides([...all.filter((s) => pageOf(s) !== page), ...getDefaultSlidesForPage(page)]);
      if (isSupabaseConfigured) {
        removed.forEach((id) => {
          deleteHeroSlideFromSupabase(id).catch(() => {});
        });
      }
    },
    []
  );

  const updateGenderCard = useCallback(
    (id: GenderCardId, updates: Partial<GenderCategoryCard>) => {
      const next = normalizeGenderCards(
        genderCardsRef.current.map((c) => {
          if (c.id !== id) return c;
          const nextImg = typeof updates.img === 'string' ? updates.img.trim() : c.img;
          return {
            ...c,
            ...updates,
            img: nextImg,
            imgWebp:
              'img' in updates && updates.imgWebp === undefined
                ? undefined
                : (updates.imgWebp ?? c.imgWebp),
          };
        })
      );
      genderCardsRef.current = next;
      setGenderCards(next);
      if (isSupabaseConfigured) {
        saveGenderCardsToSupabase(next).catch(() => {});
      }
    },
    []
  );

  const resetGenderCards = useCallback(() => {
    genderCardsRef.current = DEFAULT_GENDER_CARDS;
    setGenderCards(DEFAULT_GENDER_CARDS);
    if (isSupabaseConfigured) {
      saveGenderCardsToSupabase(DEFAULT_GENDER_CARDS).catch(() => {});
    }
  }, []);

  const updateMenCategoryCard = useCallback(
    (id: MenCategoryCardId, updates: Partial<CuratedMenCategoryCard>) => {
      const next = normalizeMenCategoryCards(
        menCategoryCardsRef.current.map((c) => {
          if (c.id !== id) return c;
          return {
            ...c,
            ...updates,
            img: typeof updates.img === 'string' ? updates.img.trim() : c.img,
          };
        })
      );
      menCategoryCardsRef.current = next;
      setMenCategoryCards(next);
      if (isSupabaseConfigured) {
        saveMenCategoryCardsToSupabase(next).catch(() => {});
      }
    },
    []
  );

  const resetMenCategoryCards = useCallback(() => {
    menCategoryCardsRef.current = DEFAULT_MEN_CATEGORY_CARDS;
    setMenCategoryCards(DEFAULT_MEN_CATEGORY_CARDS);
    if (isSupabaseConfigured) {
      saveMenCategoryCardsToSupabase(DEFAULT_MEN_CATEGORY_CARDS).catch(() => {});
    }
  }, []);

  const value = useMemo(
    () => ({
      slides,
      activeSlides,
      getPageSlides,
      getActivePageSlides,
      addSlide,
      updateSlide,
      deleteSlide,
      moveSlide,
      toggleSlideActive,
      resetPage,
      genderCards,
      updateGenderCard,
      resetGenderCards,
      menCategoryCards,
      updateMenCategoryCard,
      resetMenCategoryCards,
      pageColumnReady,
    }),
    [
      slides,
      activeSlides,
      getPageSlides,
      getActivePageSlides,
      addSlide,
      updateSlide,
      deleteSlide,
      moveSlide,
      toggleSlideActive,
      resetPage,
      genderCards,
      updateGenderCard,
      resetGenderCards,
      menCategoryCards,
      updateMenCategoryCard,
      resetMenCategoryCards,
      pageColumnReady,
    ]
  );

  return <HeroContext.Provider value={value}>{children}</HeroContext.Provider>;
}

export function useHero() {
  const context = useContext(HeroContext);
  if (!context) {
    throw new Error('useHero must be used within a HeroProvider');
  }
  return context;
}

/** Live hero slides for one storefront page (falls back to that page's defaults). */
export function usePageHeroSlides(page: string) {
  return useHero().getActivePageSlides(page);
}
