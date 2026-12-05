export type MenCategoryCardId =
  | 'mens-shoes'
  | 'mens-slippers'
  | 'mens-sandals-ortho'
  | 'mens-ethnic'
  | 'mens-flipflops-clogs';

export interface CuratedMenCategoryCard {
  id: MenCategoryCardId;
  title: string;
  subtitle: string;
  img: string;
  groupName: string;
  alt: string;
}

export const DEFAULT_MEN_CATEGORY_CARDS: CuratedMenCategoryCard[] = [
  {
    id: 'mens-shoes',
    title: 'Shoes & Sneakers',
    subtitle: 'Sneakers, Sports, Formal & Loafers',
    img: '/hero/men-cat-sports.jpg',
    groupName: 'Shoes',
    alt: "Men's Sneakers, Sports Shoes, Formal Shoes, Loafers & Boots",
  },
  {
    id: 'mens-slippers',
    title: 'Slippers',
    subtitle: 'Daily Wear, Casual, Comfort & House',
    img: '/hero/men-cat-casual.jpg',
    groupName: 'Slippers',
    alt: "Men's Daily Wear, Casual & Comfort Slippers",
  },
  {
    id: 'mens-sandals-ortho',
    title: 'Sandals & Ortho',
    subtitle: 'Sandals, Ortho Casuals & Arch Support',
    img: '/hero/men-cat-slides.jpg',
    groupName: 'Sandals & Ortho',
    alt: "Men's Sandals, Orthopaedic Casuals & Arch Support Footwear",
  },
  {
    id: 'mens-ethnic',
    title: 'Ethnic Footwear',
    subtitle: 'Traditional, Leather Ethnic & Festive',
    img: '/hero/category-men.webp',
    groupName: 'Ethnic Footwear',
    alt: "Men's Traditional, Leather Ethnic & Festive Footwear",
  },
  {
    id: 'mens-flipflops-clogs',
    title: 'Flip-Flops & Clogs',
    subtitle: 'Flip-Flops & Clogs',
    img: '/hero/men-cat-rain.jpg',
    groupName: 'Flip-Flops & Clogs',
    alt: "Men's Lightweight Flip-Flops & Cushioned Clogs",
  },
];

export function normalizeMenCategoryCards(raw?: unknown): CuratedMenCategoryCard[] {
  const incoming = Array.isArray(raw) ? (raw as Partial<CuratedMenCategoryCard>[]) : [];
  return DEFAULT_MEN_CATEGORY_CARDS.map((def) => {
    const match = incoming.find((item) => item && item.id === def.id);
    if (!match || typeof match.img !== 'string' || !match.img.trim()) {
      return { ...def };
    }
    return {
      ...def,
      title: typeof match.title === 'string' && match.title.trim() ? match.title.trim() : def.title,
      subtitle:
        typeof match.subtitle === 'string' && match.subtitle.trim()
          ? match.subtitle.trim()
          : def.subtitle,
      img: match.img.trim(),
      alt: typeof match.alt === 'string' && match.alt.trim() ? match.alt.trim() : def.alt,
    };
  });
}
