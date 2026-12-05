export type GenderCardId = 'men' | 'women' | 'kids';

export interface GenderCategoryCard {
  id: GenderCardId;
  title: string;
  to: string;
  img: string;
  imgWebp?: string;
  alt: string;
}

export const DEFAULT_GENDER_CARDS: GenderCategoryCard[] = [
  {
    id: 'men',
    title: "Men's Collection",
    to: '/collections/men',
    img: '/hero/category-men.jpg',
    imgWebp: '/hero/category-men.webp',
    alt: "Men's Collection - Handcrafted Retro Casual Sneakers",
  },
  {
    id: 'women',
    title: "Women's Collection",
    to: '/collections/women',
    img: '/hero/category-women.jpg',
    imgWebp: '/hero/category-women.webp',
    alt: "Women's Collection - Dusty Rose Retro Casual Sneakers",
  },
  {
    id: 'kids',
    title: "Kids' Collection",
    to: '/collections/kids',
    img: '/hero/category-kids.jpg',
    imgWebp: '/hero/category-kids.webp',
    alt: "Playful Kids' Sneaker Collection",
  },
];

export function normalizeGenderCards(raw?: unknown): GenderCategoryCard[] {
  const incoming = Array.isArray(raw) ? (raw as Partial<GenderCategoryCard>[]) : [];
  return DEFAULT_GENDER_CARDS.map((def) => {
    const match = incoming.find((item) => item && item.id === def.id);
    if (!match || typeof match.img !== 'string' || !match.img.trim()) {
      return { ...def };
    }
    const nextImg = match.img.trim();
    const isDefaultImg = nextImg === def.img;
    return {
      ...def,
      title: typeof match.title === 'string' && match.title.trim() ? match.title.trim() : def.title,
      img: nextImg,
      imgWebp: isDefaultImg
        ? def.imgWebp
        : typeof match.imgWebp === 'string' && match.imgWebp.trim()
          ? match.imgWebp.trim()
          : undefined,
      alt: typeof match.alt === 'string' && match.alt.trim() ? match.alt.trim() : def.alt,
    };
  });
}
