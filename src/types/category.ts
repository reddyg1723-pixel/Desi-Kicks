import type { ProductGender } from './product';

export type NavSection = 'men' | 'women' | 'kids' | 'accessories';

export interface NavSectionMeta {
  id: NavSection;
  navLabel: string;
  adminLabel: string;
  collectionPath: string;
  productCategory: string;
  defaultGender: ProductGender;
}

export const NAV_SECTIONS: NavSectionMeta[] = [
  {
    id: 'men',
    navLabel: 'Men',
    adminLabel: "Men's Collection",
    collectionPath: '/collections/men',
    productCategory: "Men's Footwear",
    defaultGender: 'Men',
  },
  {
    id: 'women',
    navLabel: 'Women',
    adminLabel: 'Women',
    collectionPath: '/collections/women',
    productCategory: "Women's Footwear",
    defaultGender: 'Women',
  },
  {
    id: 'kids',
    navLabel: 'Kids',
    adminLabel: 'Kids',
    collectionPath: '/collections/kids',
    productCategory: "Kids' Footwear",
    defaultGender: 'Kids',
  },
  {
    id: 'accessories',
    navLabel: 'Accessories',
    adminLabel: 'Other Products & Accessories',
    collectionPath: '/collections/accessories',
    productCategory: 'Accessories',
    defaultGender: 'Unisex',
  },
];

export interface StoreCategoryItem {
  id: string;
  section: NavSection;
  groupName: string;
  name: string;
  groupOrder: number;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NewCategoryInput {
  section: NavSection;
  groupName: string;
  name: string;
  groupOrder?: number;
  displayOrder?: number;
  isActive?: boolean;
}

type SeedSpec = [NavSection, string, number, string[]];

const DEFAULT_SEED_SPECS: SeedSpec[] = [
  // MEN'S COLLECTION
  ['men', 'Slippers', 1, ['Daily Wear', 'Casual', 'Comfort', 'House Slippers']],
  ['men', 'Shoes', 2, ['Sneakers', 'Sports', 'Running & Walking', 'Formal', 'Loafers', 'Canvas', 'Boots']],
  ['men', 'Ethnic Footwear', 3, ['Traditional', 'Leather Ethnic', 'Festive']],
  ['men', 'Flip-Flops & Clogs', 4, ['Flip-Flops', 'Clogs']],
  ['men', 'Sandals & Ortho', 5, ['Sandals', 'Orthopaedic Casuals', 'Orthopaedic Slippers', 'Arch Support Footwear']],

  // WOMEN
  ['women', 'Slippers & Sandals', 1, ['Daily Wear Slippers', 'Flat Slippers', 'Heel Slippers', 'Heel Sandals', 'Flat Sandals', 'House Slippers']],
  ['women', 'Fancy', 2, ['Fancy Heels', 'Pencil & Point Heels', 'Wedding Footwear', 'Fancy Flats']],
  ['women', 'Shoes', 3, ['Sneakers & Loafers', 'Casual Shoes', 'Sports Shoes', 'Canvas Shoes', 'Ballet Flats & Formal Shoes']],
  ['women', 'Ethnic Footwear & Ortho', 4, ['Traditional Chappals', 'Orthopaedic Slippers', 'Orthopaedic Sandals']],
  ['women', 'Flip-Flops & Clogs', 5, ['Flip-Flops', 'Casual Flip-Flops', 'Clogs']],

  // KIDS
  ['kids', 'Slippers & Sandals', 1, ['Daily Wear Slippers', 'Casual Slippers', 'House Slippers', 'Sandals']],
  ['kids', 'Shoes', 2, ['Casual Shoes', 'Sports Shoes', 'School Shoes', 'Light-Shoes']],
  ['kids', 'Ethnic Footwear', 3, ['Traditional Chappals', 'Festive Footwear']],
  ['kids', 'Flip-Flops & Clogs', 4, ['Flip-Flops', 'Clogs']],

  // OTHER PRODUCTS & ACCESSORIES
  ['accessories', 'Socks', 1, ['Regular Socks', 'School Socks', 'Ankle Socks', "Kids' Socks", 'Loafer Socks']],
  ['accessories', 'Belts', 2, ['Leather Belts', 'Normal Belts', "Kids' Belts", 'Women Belts']],
  [
    'accessories',
    'Care, Bags & More',
    3,
    [
      'Shoe Care & Cleaning',
      'Shoe & Footwear Accessories',
      'Sports Equipment & Accessories',
      'Bags',
      'Other Accessories',
    ],
  ],
];

const SEED_TS = '2026-12-05T00:00:00.000Z';

export const DEFAULT_STORE_CATEGORIES: StoreCategoryItem[] = DEFAULT_SEED_SPECS.flatMap(
  ([section, groupName, groupOrder, names]) =>
    names.map((name, idx) => ({
      id: `default-${section}-${groupOrder}-${idx + 1}`,
      section,
      groupName,
      name,
      groupOrder,
      displayOrder: idx + 1,
      isActive: true,
      createdAt: SEED_TS,
      updatedAt: SEED_TS,
    }))
);

export function getNavSectionMeta(section: NavSection): NavSectionMeta {
  return NAV_SECTIONS.find((s) => s.id === section) || NAV_SECTIONS[0];
}

export function mapProductCategoryToNavSection(categoryName: string): NavSection | null {
  const lower = categoryName.trim().toLowerCase();
  if (lower.includes('women')) return 'women';
  if (lower.includes('kid')) return 'kids';
  if (lower.includes('accessor') || lower.includes('other product')) return 'accessories';
  if (lower.includes('men')) return 'men';
  return null;
}
