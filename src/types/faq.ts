export const FAQ_CATEGORIES = [
  'General',
  'Sizing & Fit',
  'Orders & Shipping',
  '36h Exchange',
  'Payments & COD',
  'Craft & Care',
] as const;

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NewFaqInput {
  question: string;
  answer: string;
  category: string;
  displayOrder?: number;
  isActive?: boolean;
}
