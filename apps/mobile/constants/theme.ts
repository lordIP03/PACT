export const preferences = ['system', 'light', 'dark'] as const;
export type ThemePreference = typeof preferences[number];
export type Scheme = Exclude<ThemePreference, 'system'>;

export function parsePreference(value: unknown): ThemePreference {
  return value === 'dark' || value === 'light' ? value : 'system';
}

export function resolveScheme(preference: ThemePreference, system: Scheme | null | undefined): Scheme {
  return preference === 'system' ? system ?? 'light' : preference;
}

const brand = {
  hero: '#173F35',
  onHero: '#FFFFFF',
  heroMuted: '#CDE1D9',
  lime: '#D1F879',
  onLime: '#173F35',
  peach: '#FFBC86',
  errorBanner: '#A23724',
  warningBanner: '#915007',
};

const light = {
  ...brand,
  background: '#F1F5F3',
  surface: '#FFFFFF',
  text: '#173F35',
  muted: '#526963',
  primary: '#173F35',
  onPrimary: '#FFFFFF',
  accent: '#007859',
  tint: '#DCF5E9',
  border: 'rgba(23, 63, 53, 0.16)',
  danger: '#A23724',
  dangerTint: '#F9E6D6',
};

export type Palette = typeof light;
const dark: Palette = {
  ...brand,
  background: '#0B1512',
  surface: '#172722',
  text: '#F0F8F3',
  muted: '#ABC3BA',
  primary: '#9CE7C4',
  onPrimary: '#10211B',
  accent: '#80E5BC',
  tint: '#214638',
  border: 'rgba(207, 239, 226, 0.21)',
  danger: '#FFAA99',
  dangerTint: '#4A2924',
};

export const palettes = { light, dark };

export function formatRupees(paise: number): string {
  const rupees = paise / 100;
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatDateTime(iso: string, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      ...(timeZone ? { timeZone } : {}),
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export function haversineMetersClient(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
