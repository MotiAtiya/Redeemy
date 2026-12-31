import type { Timestamp } from 'firebase/firestore';
import type { DocumentImage } from '@/lib/imageUpload';

/**
 * Every kind of document; the catalog (category, questions, icon) is in
 * constants/documentTypes.ts. `license` is the old "licence of any kind":
 * kept for stored items, not offered any more.
 */
export type DocumentType =
  // Identity and family
  | 'id_card'
  | 'passport'
  | 'visa'
  | 'birth_certificate'
  | 'marriage_certificate'
  | 'population_registry'
  | 'firearm_license'
  // Vehicle
  | 'driving_license'
  | 'vehicle_license'
  | 'car_insurance'
  | 'license'
  // Home
  | 'rental_contract'
  | 'property_deed'
  | 'mortgage'
  // Money and taxes
  | 'bank_account_letter'
  | 'payslip'
  | 'form_106'
  | 'pension_report'
  | 'tax_assessment'
  // Insurance
  | 'health_insurance'
  | 'life_insurance'
  | 'home_insurance'
  | 'travel_insurance'
  | 'insurance'
  // Health
  | 'vaccination_record'
  | 'medical_summary'
  | 'prescription'
  | 'disability_card'
  // Education and work
  | 'diploma'
  | 'degree'
  | 'professional_license'
  | 'employment_contract'
  | 'military_discharge'
  // Anything else, named by the user
  | 'other';

/** A PDF attached to a document. */
export interface DocumentFile {
  url: string;
  /** The picked file's name, or the one given in the form, e.g. "חוזה שכירות 2026.pdf". */
  name: string;
  /** Bytes. */
  size: number;
  /** Unknown when the file is locked with a password. */
  pages?: number;
  /** The first page as a JPEG; missing when it could not be drawn. */
  thumbnailUrl?: string;
  /** Locked with a password: the viewer asks for it. */
  encrypted?: boolean;
}

export interface Document {
  id: string;
  userId: string;
  familyId?: string;
  createdBy?: string;
  createdByName?: string;
  type: DocumentType;
  customTypeName?: string;
  typeDetail?: string;
  /** The insurance company, for the types that ask for it (see the type's `insurer`). */
  insurer?: string;
  /** Whose document it is, or which car / property it is about. */
  ownerName: string;
  /** When a contract starts, or when a certificate was issued (see the type's `date`). */
  documentDate?: Date | Timestamp;
  expirationDate: Date | Timestamp;
  /** Never expires. `expirationDate` then holds a far date, for app versions that don't know this field. */
  noExpiry?: boolean;
  /**
   * It has an expiry the user did not know yet when adding it. `noExpiry` is then set too, so that
   * app versions that don't know this field show no expiry instead of a wrong one.
   */
  dateMissing?: boolean;
  /** @deprecated Use images instead */
  imageUrl?: string;
  /** @deprecated Use images instead */
  thumbnailUrl?: string;
  /** Array of uploaded images (max 3). */
  images?: DocumentImage[];
  /** Attached PDFs (max 3). */
  files?: DocumentFile[];
  notes?: string;
  /** A web link: the document online, e.g. a policy in the insurer's site. Always http(s). */
  link?: string;
  createdAt: Date | Timestamp;
  updatedAt: Date | Timestamp;
}
