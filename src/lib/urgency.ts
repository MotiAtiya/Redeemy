import type { AppColors } from '@/constants/colors';

/** How loudly a date speaks. Strong colours are kept for what needs action. */
export type Tone = 'danger' | 'warning' | 'neutral' | 'accent' | 'success';

/** Something that stops being valid: a credit, a warranty, a document. `undefined` = never. */
export function expiryTone(days: number | undefined): Tone {
  if (days === undefined) return 'neutral';
  if (days < 7) return 'danger';
  return days <= 30 ? 'warning' : 'neutral';
}

/** A subscription about to renew, end or change its price. */
export function subscriptionTone(days: number): Tone {
  return days <= 7 ? 'warning' : 'neutral';
}

/** A birthday is never an alarm. */
export function occasionTone(days: number): Tone {
  return days <= 7 ? 'accent' : 'neutral';
}

export function toneColors(tone: Tone, colors: AppColors): { color: string; bgColor: string } {
  switch (tone) {
    case 'danger': return { color: colors.urgencyRed, bgColor: colors.urgencyRedSurface };
    case 'warning': return { color: colors.urgencyAmber, bgColor: colors.urgencyAmberSurface };
    case 'success': return { color: colors.urgencyGreen, bgColor: colors.urgencyGreenSurface };
    case 'accent': return { color: colors.primary, bgColor: colors.primarySurface };
    case 'neutral': return { color: colors.textSecondary, bgColor: colors.neutralSurface };
  }
}
