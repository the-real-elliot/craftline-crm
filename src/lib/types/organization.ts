export interface Organization {
  id: string;
  name: string;
  slug: string;
  description: string;
  ownerId: string;
  businessType: string;
  logoURL: string | null;
  memberCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOrganizationInput {
  name: string;
  description: string;
  businessType: string;
}

export const BUSINESS_TYPES = [
  'Technology',
  'E-Commerce',
  'Consulting',
  'Manufacturing',
  'Healthcare',
  'Education',
  'Finance',
  'Real Estate',
  'Marketing',
  'Other',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];
