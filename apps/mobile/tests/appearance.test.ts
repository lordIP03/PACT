import { palettes, parsePreference, resolveScheme, type Palette } from '@/constants/theme';
import { loadAppearance, saveAppearance } from '@/storage/appearance';

const mockExec = jest.fn();
jest.mock('expo-sqlite', () => ({
  openDatabase: () => ({ execAsync: mockExec }),
}));

test('system follows device changes while explicit preferences remain fixed', () => {
  for (const system of ['light', 'dark'] as const) {
    expect(resolveScheme('system', system)).toBe(system);
    expect(resolveScheme('light', system)).toBe('light');
    expect(resolveScheme('dark', system)).toBe('dark');
  }
  expect(resolveScheme('system', null)).toBe('light');
  expect(parsePreference('unknown')).toBe('system');
});

test('first launch uses the system and saved choices load on subsequent launches', async () => {
  let saved: string | undefined;
  mockExec.mockImplementation(async ([{ sql, args }]) => {
    if (sql.startsWith('INSERT')) saved = args[0];
    return [{ rows: sql.startsWith('SELECT') && saved ? [{ value: saved }] : [] }];
  });
  expect(await loadAppearance()).toBe('system');
  await saveAppearance('dark');
  expect(await loadAppearance()).toBe('dark');
  await Promise.all([saveAppearance('light'), saveAppearance('dark'), saveAppearance('system')]);
  expect(await loadAppearance()).toBe('system');
  mockExec.mockResolvedValueOnce([{ error: new Error('disk full') }]);
  await expect(saveAppearance('dark')).rejects.toThrow('disk full');
  await saveAppearance('light');
  expect(await loadAppearance()).toBe('light');
});

function luminance(hex: string) {
  const channels = [1, 3, 5].map(index => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

test.each(['light', 'dark'] as const)('%s palette keeps labels readable on their surfaces', scheme => {
  const colors = palettes[scheme];
  function check(text: keyof Palette, background: keyof Palette) {
    const a = luminance(colors[text]);
    const b = luminance(colors[background]);
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
  for (const surface of ['surface', 'background', 'tint'] as const) {
    check('text', surface);
    check('muted', surface);
    check('accent', surface);
  }
  check('danger', 'surface');
  check('danger', 'dangerTint');
  check('onPrimary', 'primary');
  check('onPrimary', 'danger');
  check('onLime', 'lime');
  check('onHero', 'hero');
  check('onHero', 'errorBanner');
  check('onHero', 'warningBanner');
});
