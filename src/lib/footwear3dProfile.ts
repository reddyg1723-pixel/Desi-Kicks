import { SIZES_BY_GENDER } from '../constants/taxonomy';
import type { ProductGender } from '../types/product';

export type FootwearSilhouette =
  | 'chappal'
  | 'sandal'
  | 'boot'
  | 'ethnic'
  | 'loafer'
  | 'sneaker';

export type ShoeStance = 'pair' | 'left' | 'right';

export interface Footwear3DProfile {
  silhouette: FootwearSilhouette;
  silhouetteLabel: string;
  gender: ProductGender;
  sizes: string[];
  defaultOrbit: string;
  genderScaleFactor: number;
}

const UK_SIZE_NUMERIC_SCALE: Record<number, number> = {
  1: 0.78,
  2: 0.81,
  3: 0.84,
  4: 0.88,
  5: 0.91,
  6: 0.94,
  7: 0.97,
  8: 1.0,
  9: 1.03,
  10: 1.06,
  11: 1.09,
  12: 1.12,
};

export function resolveFootwear3DProfile(params: {
  productName: string;
  category?: string;
  subcategory?: string;
  gender?: ProductGender;
  availableSizes?: string[];
}): Footwear3DProfile {
  const combined = `${params.productName} ${params.category || ''} ${params.subcategory || ''}`.toLowerCase();

  let gender: ProductGender = params.gender || 'Unisex';
  if (!params.gender) {
    if (
      combined.includes('women') ||
      combined.includes('heel') ||
      combined.includes('wedge') ||
      combined.includes('mule') ||
      combined.includes('jutti')
    ) {
      gender = 'Women';
    } else if (
      combined.includes('kids') ||
      combined.includes('boy') ||
      combined.includes('girl') ||
      combined.includes('school')
    ) {
      gender = 'Kids';
    } else if (
      combined.includes("men's") ||
      combined.includes('mens') ||
      combined.includes('sherwani') ||
      combined.includes('oxford') ||
      combined.includes('derby')
    ) {
      gender = 'Men';
    }
  }

  let silhouette: FootwearSilhouette = 'sneaker';
  let silhouetteLabel = 'Athletic Sneaker';

  if (
    combined.includes('chappal') ||
    combined.includes('slide') ||
    combined.includes('kolhapuri') ||
    combined.includes('slipper') ||
    combined.includes('flip')
  ) {
    silhouette = 'chappal';
    silhouetteLabel = combined.includes('kolhapuri')
      ? 'Kolhapuri Chappal'
      : combined.includes('slide')
      ? 'Comfort Slide'
      : 'Comfort Chappal';
  } else if (
    combined.includes('heel') ||
    combined.includes('sandal') ||
    combined.includes('wedge') ||
    combined.includes('mule')
  ) {
    silhouette = 'sandal';
    silhouetteLabel = combined.includes('heel') ? 'Block Heel Sandal' : 'Strappy Sandal';
  } else if (
    combined.includes('boot') ||
    combined.includes('chelsea') ||
    combined.includes('high-top') ||
    combined.includes('high top')
  ) {
    silhouette = 'boot';
    silhouetteLabel = combined.includes('chelsea') ? 'Chelsea Boot' : 'Ankle Boot';
  } else if (
    combined.includes('mojari') ||
    combined.includes('jutti') ||
    combined.includes('sherwani') ||
    combined.includes('ethnic') ||
    combined.includes('zari') ||
    combined.includes('festive')
  ) {
    silhouette = 'ethnic';
    silhouetteLabel = combined.includes('jutti') ? 'Embroidered Jutti' : 'Handcrafted Mojari';
  } else if (
    combined.includes('loafer') ||
    combined.includes('penny') ||
    combined.includes('oxford') ||
    combined.includes('derby') ||
    combined.includes('brogue') ||
    combined.includes('monk') ||
    combined.includes('formal') ||
    combined.includes('slip-on') ||
    combined.includes('slip on')
  ) {
    silhouette = 'loafer';
    silhouetteLabel = combined.includes('slip') ? 'Knit Slip-On' : 'Heritage Loafer';
  }

  const ukSizesFromProduct = (params.availableSizes || []).filter((s) => /\bUK\s*\d+/i.test(s));
  const sizes =
    ukSizesFromProduct.length > 0
      ? ukSizesFromProduct
      : [...SIZES_BY_GENDER[gender]];

  const defaultOrbitBySilhouette: Record<FootwearSilhouette, string> = {
    chappal: '32deg 55deg 108%',
    sandal: '38deg 70deg 108%',
    boot: '36deg 76deg 112%',
    ethnic: '35deg 68deg 108%',
    loafer: '34deg 70deg 108%',
    sneaker: '35deg 72deg 108%',
  };

  const defaultOrbit = defaultOrbitBySilhouette[silhouette];

  const genderScaleFactor =
    gender === 'Women' ? 0.94 : gender === 'Kids' ? 0.84 : 1.0;

  return {
    silhouette,
    silhouetteLabel,
    gender,
    sizes,
    defaultOrbit,
    genderScaleFactor,
  };
}

export function getSizeScaleString(sizeLabel: string, genderScaleFactor = 1.0): string {
  const match = sizeLabel.match(/\d+/);
  const ukNum = match ? parseInt(match[0], 10) : 8;
  const base = UK_SIZE_NUMERIC_SCALE[ukNum] ?? 1.0;
  const finalScale = Number((base * genderScaleFactor).toFixed(3));
  return `${finalScale} ${finalScale} ${finalScale}`;
}
