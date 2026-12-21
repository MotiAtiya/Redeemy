import type { DocumentImage } from '@/lib/imageUpload';

export enum WarrantyStatus {
  ACTIVE  = 'active',
  CLOSED  = 'closed',   // manually closed by user
  EXPIRED = 'expired',  // reserved for future Firestore-side expiry jobs (not used client-side)
}

export interface Warranty {
  id: string;
  userId: string;
  storeName: string;

  // v2 product identity (new records)
  productType?: string;   // id from WARRANTY_PRODUCT_TYPES
  brand?: string;         // from WARRANTY_BRANDS, optional
  model?: string;         // free text, optional

  /** @deprecated v1 — kept for backward compat with existing records */
  productName?: string;
  /** @deprecated v1 — kept for backward compat */
  category?: string;
  expirationDate?: Date;
  noExpiry: boolean;
  reminderDays: number;
  notes: string;
  /** A web link: the digital receipt the store sent, or the maker's warranty page. Always http(s). */
  link?: string;
  imageUri?: string;
  /** @deprecated Use images instead */
  imageUrl?: string;
  /** @deprecated Use images instead */
  thumbnailUrl?: string;
  /** Array of uploaded images (max 3). */
  images?: DocumentImage[];
  status: WarrantyStatus;
  notificationId?: string;
  expirationNotificationId?: string;
  closedAt?: Date;
  // Family sharing
  familyId?: string;
  createdBy?: string;
  createdByName?: string;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
}
