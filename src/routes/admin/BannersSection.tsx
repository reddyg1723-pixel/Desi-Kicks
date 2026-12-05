import { useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import type { HeroSlide } from '../../context/HeroContext';
import { HERO_PAGES, getHeroPageMeta } from '../../constants/heroPages';
import {
  DEFAULT_GENDER_CARDS,
  type GenderCardId,
  type GenderCategoryCard,
} from '../../constants/genderCards';
import {
  DEFAULT_MEN_CATEGORY_CARDS,
  type MenCategoryCardId,
  type CuratedMenCategoryCard,
} from '../../constants/menCategoryCards';
import { ImageUploadField } from './ImageUploadField';

interface BannersSectionProps {
  /** Selected storefront page (see HERO_PAGES). */
  page: string;
  onPageChange: (page: string) => void;
  getPageSlides: (page: string) => HeroSlide[];
  /** false = the per-page SQL script has not been run yet. */
  pageColumnReady: boolean | null;
  onMove: (idx: number, dir: 'up' | 'down') => void;
  onToggleActive: (id: string) => void;
  onEdit: (slide: HeroSlide) => void;
  onDelete: (id: string, title: string) => void;
  onAdd: () => void;
  onReset: () => void;
  genderCards: GenderCategoryCard[];
  onUpdateGenderCard: (id: GenderCardId, updates: Partial<GenderCategoryCard>) => void;
  onResetGenderCards: () => void;
  menCategoryCards: CuratedMenCategoryCard[];
  onUpdateMenCategoryCard: (id: MenCategoryCardId, updates: Partial<CuratedMenCategoryCard>) => void;
  onResetMenCategoryCards: () => void;
  showToast: (msg: string) => void;
}

function CollectionCardImageEditor({
  title,
  subtitle,
  img,
  defaultImg,
  alt,
  savedLabel,
  onSave,
  onReset,
  showToast,
}: {
  title: string;
  subtitle: string;
  img: string;
  defaultImg: string;
  alt: string;
  savedLabel: string;
  onSave: (nextImg: string) => void;
  onReset: () => void;
  showToast: (msg: string) => void;
}) {
  const [draftImg, setDraftImg] = useState(img);

  const trimmed = draftImg.trim();
  const isDirty = Boolean(trimmed) && trimmed !== img;
  const isCustom = img !== defaultImg;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-gray-900 truncate">{title}</h3>
          <p className="text-[11px] font-mono text-gray-400 truncate">{subtitle}</p>
        </div>
        {isCustom && (
          <button
            type="button"
            onClick={() => {
              onReset();
              showToast(`${title} reset to default image.`);
            }}
            className="shrink-0 text-[11px] font-semibold text-gray-500 hover:text-gray-900 underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      <div className="w-full aspect-[4/5] rounded-xl overflow-hidden bg-neutral-100 border border-gray-200">
        <img
          src={trimmed || img}
          alt={alt}
          className="w-full h-full object-cover object-center"
          onError={(e) => {
            (e.target as HTMLImageElement).src = defaultImg;
          }}
        />
      </div>

      <ImageUploadField
        label="Card Image (4:5 Portrait)"
        value={draftImg}
        onChange={setDraftImg}
        folder="hero"
        compact
      />

      <button
        type="button"
        disabled={!isDirty}
        onClick={() => {
          if (!trimmed) return;
          onSave(trimmed);
          showToast(`${title} image updated!`);
        }}
        className={`w-full py-2 rounded-xl text-xs font-bold transition ${
          isDirty
            ? 'bg-primary hover:bg-[#5E0018] text-white shadow-sm cursor-pointer'
            : 'bg-gray-100 text-gray-400 cursor-not-allowed'
        }`}
      >
        {isDirty ? 'Save Collection Image' : savedLabel}
      </button>
    </div>
  );
}

export function BannersSection({
  page,
  onPageChange,
  getPageSlides,
  pageColumnReady,
  onMove,
  onToggleActive,
  onEdit,
  onDelete,
  onAdd,
  onReset,
  genderCards,
  onUpdateGenderCard,
  onResetGenderCards,
  menCategoryCards,
  onUpdateMenCategoryCard,
  onResetMenCategoryCards,
  showToast,
}: BannersSectionProps) {
  const pageMeta = getHeroPageMeta(page);
  const heroSlides = getPageSlides(page);
  const activeHeroSlides = heroSlides.filter((s) => s.isActive !== false);

  return (
    <div className="space-y-6 max-w-6xl">
      {pageColumnReady === false && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-800">
          <p className="font-bold text-red-900">Database update needed</p>
          <p className="mt-0.5">
            Banners for pages other than the homepage are only kept in this browser until the SQL script{' '}
            <code className="font-mono bg-white/70 px-1 rounded">supabase/migrations/20261202_04_hero_banners_per_page.sql</code>{' '}
            is run in the Supabase SQL editor.
          </p>
        </div>
      )}

      {/* Page picker */}
      <div className="bg-white rounded-2xl border border-gray-200 p-3 shadow-xs">
        <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">Choose a page</p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {HERO_PAGES.map((p) => {
            const count = getPageSlides(p.id).filter((s) => s.isActive !== false).length;
            const selected = p.id === page;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onPageChange(p.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  selected ? 'bg-gray-900 text-white shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <span>{p.label}</span>
                <span className={`text-[10px] font-bold px-1.5 rounded-full ${selected ? 'bg-white/20' : 'bg-white text-gray-500'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900">{pageMeta.label} Hero Banners</h2>
            <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-0.5 rounded-full">
              {activeHeroSlides.length} Live / {heroSlides.length} Total
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl">
            {pageMeta.layout === 'login'
              ? 'The image shown beside the sign-in form on '
              : 'The rotating banners at the top of '}
            <span className="font-mono">{pageMeta.path}</span>.{' '}
            {pageMeta.layout === 'login'
              ? 'Only the first active banner is used.'
              : 'Every active slide rotates in the order below.'}{' '}
            If a page has no active banners, it shows its original built-in banner.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-stretch md:self-auto">
          <button
            type="button"
            onClick={() => {
              if (confirm(`Reset the ${pageMeta.label} banners to the original defaults? Custom slides on this page will be removed.`)) {
                onReset();
                showToast(`${pageMeta.label} banners reset to defaults.`);
              }
            }}
            className="flex-1 md:flex-initial px-3.5 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 text-xs font-semibold transition cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="flex-1 md:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-[#5E0018] text-white text-xs font-bold transition shadow-sm cursor-pointer"
          >
            <span className="text-base leading-none font-black">+</span>
            <span>Add Banner Slide</span>
          </button>
        </div>
      </div>

      {/* Responsive Tip Banner */}
      <div className="bg-gradient-to-r from-amber-50 to-orange-50/50 border border-amber-200/80 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900">
        <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5 font-bold">
          💡
        </div>
        <div className="flex-1">
          <p className="font-semibold text-amber-950">Art Direction & Image Dimensions Guide</p>
          <p className="text-amber-800/90 mt-0.5">
            {pageMeta.layout === 'home'
              ? 'Desktop: 16:9 landscape (1920×1080px). Mobile (optional): 9:16 portrait (1080×1920px).'
              : pageMeta.layout === 'login'
              ? 'Desktop: tall portrait (1080×1440px). Mobile (optional): short wide strip (1200×450px).'
              : 'Desktop: wide 2.4:1 banner (1920×800px). Mobile (optional): about 16:7 (1200×525px).'}{' '}
            If the mobile image is left out, the desktop image is used on phones too.
          </p>
        </div>
      </div>

      {/* Banners List */}
      <div className="space-y-4">
        {heroSlides.map((slide, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === heroSlides.length - 1;
          const isLive = slide.isActive !== false;

          return (
            <div
              key={slide.id}
              className={`bg-white rounded-2xl border transition-all ${
                isLive ? 'border-gray-200 hover:border-gray-300' : 'border-dashed border-gray-300 opacity-75'
              } p-5 shadow-xs flex flex-col md:flex-row gap-5 items-stretch md:items-center`}
            >
              {/* Position + Reorder Controls */}
              <div className="flex md:flex-col items-center justify-between md:justify-center gap-1 shrink-0">
                <span className="w-8 h-8 rounded-lg bg-gray-100 text-gray-700 font-extrabold text-xs flex items-center justify-center">
                  #{idx + 1}
                </span>
                <div className="flex md:flex-col gap-1">
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => onMove(idx, 'up')}
                    title="Move slide earlier in rotation"
                    className={`p-1.5 rounded-lg border text-xs transition ${
                      isFirst
                        ? 'border-gray-100 text-gray-300 cursor-not-allowed'
                        : 'border-gray-200 text-gray-600 hover:bg-gray-100 cursor-pointer'
                    }`}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => onMove(idx, 'down')}
                    title="Move slide later in rotation"
                    className={`p-1.5 rounded-lg border text-xs transition ${
                      isLast
                        ? 'border-gray-100 text-gray-300 cursor-not-allowed'
                        : 'border-gray-200 text-gray-600 hover:bg-gray-100 cursor-pointer'
                    }`}
                  >
                    ▼
                  </button>
                </div>
              </div>

              {/* Thumbnail Preview */}
              <div className="relative w-full md:w-56 h-32 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 shrink-0 group">
                <img
                  src={slide.img}
                  alt={slide.alt || slide.title}
                  className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=800&auto=format&fit=crop';
                  }}
                />
              </div>

              {/* Details & Target */}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-extrabold text-gray-900 text-sm truncate">
                    {slide.alt || slide.title || 'Full-Bleed Visual Banner'}
                  </h3>
                  {slide.isFullBanner ? (
                    <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded border border-blue-200">
                      Full-Bleed Banner
                    </span>
                  ) : (
                    <span className="bg-purple-50 text-purple-700 text-[10px] font-bold px-2 py-0.5 rounded border border-purple-200">
                      Split Card Style
                    </span>
                  )}
                  {slide.mobileImg && (
                    <span className="bg-orange-50 text-primary text-[10px] font-bold px-2 py-0.5 rounded border border-orange-200">
                      + 9:16 Mobile
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleActive(slide.id)}
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full transition cursor-pointer ${
                      isLive
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                    }`}
                  >
                    {isLive ? '● Live on Store' : '○ Draft (Hidden)'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 pt-1">
                  <span className="flex items-center gap-1 font-mono text-[11px] bg-gray-50 px-2 py-0.5 rounded border border-gray-100">
                    <span className="text-gray-400">Target Link:</span> {slide.to || 'no link'}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-gray-400 truncate max-w-sm" title={slide.img}>
                    <span className="text-gray-400">Image:</span> {slide.img}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end md:flex-col gap-2 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-gray-100">
                <button
                  type="button"
                  onClick={() => onEdit(slide)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-orange-50 hover:text-primary hover:border-orange-200 text-xs font-semibold transition cursor-pointer"
                >
                  <Icon name="edit" className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const bannerLabel = slide.alt || slide.title || 'Untitled Banner';
                    if (confirm(`Delete banner "${bannerLabel}"?`)) {
                      onDelete(slide.id, bannerLabel);
                      showToast('Hero banner deleted.');
                    }
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-xs font-semibold transition cursor-pointer"
                >
                  <Icon name="trash" className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          );
        })}

        {heroSlides.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
            <div className="w-14 h-14 bg-gray-100 text-gray-400 rounded-2xl flex items-center justify-center mx-auto mb-3">
              <Icon name="photo_camera" className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-gray-800 mb-1">No Hero Banners</h3>
            <p className="text-xs text-gray-400 max-w-sm mx-auto mb-4">
              You currently have no hero slides configured. Click below to add one or reset defaults.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onReset}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Reset Factory Slides
              </button>
              <button
                type="button"
                onClick={onAdd}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] cursor-pointer"
              >
                + Add First Banner
              </button>
            </div>
          </div>
        )}
      </div>

      {page === 'home' && (
        <div className="space-y-4 pt-2 border-t border-gray-200/80">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900">Homepage Collection Cards</h2>
                <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-0.5 rounded-full">
                  3 Cards (Men · Women · Kids)
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                The 3 portrait category cards displayed right below the hero carousel on{' '}
                <span className="font-mono">/</span>. Recommended size: 4:5 portrait (e.g. 1080×1350px).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (confirm("Reset Men's, Women's, and Kids' homepage collection card images to defaults?")) {
                  onResetGenderCards();
                  showToast('Homepage collection card images reset to defaults.');
                }
              }}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 text-xs font-semibold transition cursor-pointer shrink-0"
            >
              Reset All 3 Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {genderCards.map((card) => {
              const defaultCard = DEFAULT_GENDER_CARDS.find((d) => d.id === card.id)!;
              return (
                <CollectionCardImageEditor
                  key={`${card.id}-${card.img}`}
                  title={card.title}
                  subtitle={card.to}
                  img={card.img}
                  defaultImg={defaultCard.img}
                  alt={card.alt}
                  savedLabel="Saved on Homepage"
                  onSave={(nextImg) => onUpdateGenderCard(card.id, { img: nextImg })}
                  onReset={() =>
                    onUpdateGenderCard(card.id, {
                      img: defaultCard.img,
                      imgWebp: defaultCard.imgWebp,
                    })
                  }
                  showToast={showToast}
                />
              );
            })}
          </div>
        </div>
      )}

      {page === 'men' && (
        <div className="space-y-4 pt-2 border-t border-gray-200/80">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900">Footwear for Men Cards</h2>
                <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-0.5 rounded-full">
                  {menCategoryCards.length} Category Cards
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                The {menCategoryCards.length} portrait category tiles displayed under &ldquo;Footwear for Men&rdquo; on{' '}
                <span className="font-mono">/collections/men</span>. Recommended size: 4:5 portrait (e.g. 1080×1350px).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Reset all ${menCategoryCards.length} Footwear for Men category card images to defaults?`)) {
                  onResetMenCategoryCards();
                  showToast('Footwear for Men card images reset to defaults.');
                }
              }}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 text-xs font-semibold transition cursor-pointer shrink-0"
            >
              Reset All Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {menCategoryCards.map((card) => {
              const defaultCard = DEFAULT_MEN_CATEGORY_CARDS.find((d) => d.id === card.id)!;
              return (
                <CollectionCardImageEditor
                  key={`${card.id}-${card.img}`}
                  title={card.title}
                  subtitle={card.subtitle}
                  img={card.img}
                  defaultImg={defaultCard.img}
                  alt={card.alt}
                  savedLabel="Saved on Men Page"
                  onSave={(nextImg) => onUpdateMenCategoryCard(card.id, { img: nextImg })}
                  onReset={() =>
                    onUpdateMenCategoryCard(card.id, { img: defaultCard.img })
                  }
                  showToast={showToast}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
