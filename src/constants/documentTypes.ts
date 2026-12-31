import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import type { QuickMonths } from '@/components/redeemy/ExpiryField';
import type { DocumentType } from '@/types/documentTypes';

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export type DocumentCategory = 'identity' | 'vehicle' | 'home' | 'finance' | 'insurance' | 'health' | 'career' | 'other';

export interface DocumentTypeInfo {
  category: DocumentCategory;
  icon: IoniconsName;
  /** `ask`: "until when is it valid?" (no end is an answer too). `none`: it doesn't expire, so it isn't asked. */
  expiry: 'ask' | 'none';
  /** Common periods for the expiry question, in months from today. */
  quickMonths?: QuickMonths[];
  /** What the name is: a person (default), a car, or a property. */
  owner?: 'person' | 'vehicle' | 'property';
  /** An optional date of its own: when a contract starts, or when a certificate was issued. */
  date?: 'start' | 'issued';
  /** An insurance policy: asks which company it is with. */
  insurer?: boolean;
  /** A reminder this many days before the expiry, on top of the user's own one. */
  earlyReminderDays?: number;
  /** The official page where it is renewed, shown on the detail screen. */
  renewalUrl?: string;
  /** Shown for stored items only; not offered when adding. */
  legacy?: boolean;
}

// Where Israeli documents are renewed (gov.il service pages, checked 2026-12)
const BIOMETRIC_RENEWAL = 'https://www.gov.il/he/service/application-for-biometric-passport-or-idcard';
const DRIVING_LICENSE_RENEWAL = 'https://www.gov.il/he/service/driving_license_renewal';
const VEHICLE_LICENSE_RENEWAL = 'https://www.gov.il/he/service/car_licence_renewal';

/**
 * The catalog of document types: what an average household keeps and is asked for
 * (identity papers, car, home, money and taxes, insurance, health, studies and work).
 * Its order is the order of the choices in the form.
 */
export const DOCUMENT_TYPES: Record<DocumentType, DocumentTypeInfo> = {
  id_card:              { category: 'identity', icon: 'person-circle-outline', expiry: 'ask', quickMonths: [60, 120], renewalUrl: BIOMETRIC_RENEWAL },
  // Many countries let in only passports valid for six more months
  passport:             { category: 'identity', icon: 'airplane-outline', expiry: 'ask', quickMonths: [60, 120], earlyReminderDays: 180, renewalUrl: BIOMETRIC_RENEWAL },
  visa:                 { category: 'identity', icon: 'globe-outline', expiry: 'ask', quickMonths: [3, 6, 12, 24] },
  birth_certificate:    { category: 'identity', icon: 'happy-outline', expiry: 'none' },
  marriage_certificate: { category: 'identity', icon: 'heart-outline', expiry: 'none' },
  population_registry:  { category: 'identity', icon: 'people-outline', expiry: 'none', date: 'issued' },
  firearm_license:      { category: 'identity', icon: 'shield-half-outline', expiry: 'ask', quickMonths: [12, 36] },

  driving_license:      { category: 'vehicle', icon: 'car-outline', expiry: 'ask', quickMonths: [24, 60, 120], renewalUrl: DRIVING_LICENSE_RENEWAL },
  vehicle_license:      { category: 'vehicle', icon: 'car-sport-outline', expiry: 'ask', quickMonths: [12], owner: 'vehicle', renewalUrl: VEHICLE_LICENSE_RENEWAL },
  car_insurance:        { category: 'vehicle', icon: 'shield-checkmark-outline', expiry: 'ask', quickMonths: [12], owner: 'vehicle', insurer: true },
  license:              { category: 'vehicle', icon: 'card-outline', expiry: 'ask', quickMonths: [12, 60, 120], legacy: true },

  // Ending or extending a lease is decided months ahead
  rental_contract:      { category: 'home', icon: 'key-outline', expiry: 'ask', quickMonths: [12, 24], owner: 'property', date: 'start', earlyReminderDays: 90 },
  property_deed:        { category: 'home', icon: 'business-outline', expiry: 'none', owner: 'property', date: 'issued' },
  mortgage:             { category: 'home', icon: 'trending-down-outline', expiry: 'ask', owner: 'property', date: 'start' },

  bank_account_letter:  { category: 'finance', icon: 'card-outline', expiry: 'none', date: 'issued' },
  payslip:              { category: 'finance', icon: 'cash-outline', expiry: 'none' },
  form_106:             { category: 'finance', icon: 'receipt-outline', expiry: 'none' },
  pension_report:       { category: 'finance', icon: 'trending-up-outline', expiry: 'none' },
  tax_assessment:       { category: 'finance', icon: 'calculator-outline', expiry: 'none' },

  health_insurance:     { category: 'insurance', icon: 'fitness-outline', expiry: 'ask', quickMonths: [12], insurer: true },
  life_insurance:       { category: 'insurance', icon: 'heart-circle-outline', expiry: 'ask', quickMonths: [12], insurer: true },
  home_insurance:       { category: 'insurance', icon: 'home-outline', expiry: 'ask', quickMonths: [12], owner: 'property', insurer: true },
  travel_insurance:     { category: 'insurance', icon: 'earth-outline', expiry: 'ask', quickMonths: [3], insurer: true },
  insurance:            { category: 'insurance', icon: 'umbrella-outline', expiry: 'ask', quickMonths: [12], insurer: true },

  vaccination_record:   { category: 'health', icon: 'bandage-outline', expiry: 'none' },
  medical_summary:      { category: 'health', icon: 'document-text-outline', expiry: 'none', date: 'issued' },
  prescription:         { category: 'health', icon: 'flask-outline', expiry: 'ask', quickMonths: [3, 6, 12] },
  disability_card:      { category: 'health', icon: 'accessibility-outline', expiry: 'ask', quickMonths: [12, 36, 60] },

  diploma:              { category: 'career', icon: 'school-outline', expiry: 'none' },
  degree:               { category: 'career', icon: 'ribbon-outline', expiry: 'none' },
  professional_license: { category: 'career', icon: 'briefcase-outline', expiry: 'ask', quickMonths: [12, 24, 60] },
  employment_contract:  { category: 'career', icon: 'create-outline', expiry: 'ask', quickMonths: [12], date: 'start' },
  military_discharge:   { category: 'career', icon: 'medal-outline', expiry: 'none' },

  other:                { category: 'other', icon: 'document-outline', expiry: 'ask', quickMonths: [12, 60, 120] },
};

export const DOCUMENT_CATEGORIES: { category: DocumentCategory; icon: IoniconsName }[] = [
  { category: 'identity', icon: 'id-card-outline' },
  { category: 'vehicle', icon: 'car-outline' },
  { category: 'home', icon: 'home-outline' },
  { category: 'finance', icon: 'wallet-outline' },
  { category: 'insurance', icon: 'umbrella-outline' },
  { category: 'health', icon: 'medkit-outline' },
  { category: 'career', icon: 'school-outline' },
  { category: 'other', icon: 'folder-outline' },
];

const ALL_TYPES = Object.keys(DOCUMENT_TYPES) as DocumentType[];

/**
 * The type's catalog entry. A type this version doesn't know (written by a newer
 * one) is shown as "other".
 */
export function documentTypeInfo(type: DocumentType): DocumentTypeInfo {
  return DOCUMENT_TYPES[type] ?? DOCUMENT_TYPES.other;
}

/** The types offered in a category, in order. `keep` stays offered even when it is an old type. */
export function documentTypesIn(category: DocumentCategory, keep?: DocumentType): DocumentType[] {
  return ALL_TYPES.filter((type) => DOCUMENT_TYPES[type].category === category && (!DOCUMENT_TYPES[type].legacy || type === keep));
}

/** Position in the catalog, for sorting by type. */
export function documentTypeOrder(type: DocumentType): number {
  const index = ALL_TYPES.indexOf(type);
  return index === -1 ? ALL_TYPES.length : index;
}
