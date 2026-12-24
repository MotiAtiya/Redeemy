export interface AppColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  /** Thin lines between rows. Too light for the outline of a field: use `border`. */
  separator: string;
  /** Outline of anything that can be filled in or chosen. */
  border: string;
  primary: string;
  /** Text and icons on a `primary` fill. */
  onPrimary: string;
  primarySurface: string;
  /** Quiet fill for badges and tags that carry no urgency. */
  neutralSurface: string;
  disabledSurface: string;
  disabledText: string;
  iconInactive: string;
  iconActive: string;
  danger: string;
  /** Text and icons on a `danger` fill. */
  onDanger: string;
  urgencyRed: string;
  urgencyAmber: string;
  urgencyGreen: string;
  urgencyRedSurface: string;
  urgencyAmberSurface: string;
  urgencyGreenSurface: string;
  /** Brand drawings (logo, illustrations, loaders): a lighter and a deeper shade of `primary`, the calendar rings, and the amber reminder dot. Never for text. */
  brandSoft: string;
  brandDeep: string;
  brandRing: string;
  brandAccent: string;
}

export const lightColors: AppColors = {
  background: '#F0FDFA',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#566663',
  textTertiary: '#5F6F6C',
  separator: '#E3ECE9',
  border: '#83948F',
  primary: '#387466',
  onPrimary: '#FFFFFF',
  primarySurface: '#DDF0EB',
  neutralSurface: '#E8EFED',
  disabledSurface: '#E3ECE9',
  disabledText: '#5F6F6C',
  iconInactive: '#83948F',
  iconActive: '#387466',
  danger: '#C62828',
  onDanger: '#FFFFFF',
  urgencyRed: '#B91C1C',
  urgencyAmber: '#92400E',
  urgencyGreen: '#166534',
  urgencyRedSurface: '#FEE2E2',
  urgencyAmberSurface: '#FEF3C7',
  urgencyGreenSurface: '#DCFCE7',
  brandSoft: '#8FC7BA',
  brandDeep: '#2F6A5C',
  brandRing: '#24544A',
  brandAccent: '#F2B84B',
};

export const darkColors: AppColors = {
  background: '#0D1F1E',
  surface: '#172928',
  surfaceElevated: '#1E3432',
  textPrimary: '#F0FDFA',
  textSecondary: '#A3B5B1',
  textTertiary: '#8FA39F',
  separator: '#2F4643',
  border: '#5F7C77',
  primary: '#7DBDB1',
  onPrimary: '#0D1F1E',
  primarySurface: '#1F423E',
  neutralSurface: '#243836',
  disabledSurface: '#2A3F3C',
  disabledText: '#8FA39F',
  iconInactive: '#8FA39F',
  iconActive: '#7DBDB1',
  danger: '#F47C79',
  onDanger: '#0D1F1E',
  urgencyRed: '#EF5350',
  urgencyAmber: '#F59E0B',
  urgencyGreen: '#4ADE80',
  urgencyRedSurface: '#3B1212',
  urgencyAmberSurface: '#3B2A0A',
  urgencyGreenSurface: '#0D2B1A',
  brandSoft: '#4E8C81',
  brandDeep: '#5FA396',
  brandRing: '#3E7D72',
  brandAccent: '#F2B84B',
};
