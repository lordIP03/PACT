import { useWeather } from '@/components/WeatherChip';
import * as Location from 'expo-location';

jest.mock('react-native', () => ({
  AppState: { currentState: 'active' },
  StyleSheet: { create: (styles: unknown) => styles },
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryFn }: { queryFn: (ctx: { signal: AbortSignal }) => unknown }) =>
    queryFn({ signal: new AbortController().signal }),
}));

const permissions = Location.getForegroundPermissionsAsync as jest.Mock;
const lastPosition = Location.getLastKnownPositionAsync as jest.Mock;
afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

it.each([[true, 'permission'], [false, 'settings']] as const)(
  'shows the right recovery action when canAskAgain is %s', async (canAskAgain, action) => {
    permissions.mockResolvedValue({ granted: false, canAskAgain });
    await expect(useWeather()).resolves.toBe(action);
    expect(lastPosition).not.toHaveBeenCalled();
  },
);

it('offers location settings when the device location switch is off', async () => {
  permissions.mockResolvedValue({ granted: true });
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
  await expect(useWeather()).resolves.toBe('services');
  expect(lastPosition).not.toHaveBeenCalled();
});

it('sends rounded coordinates and displays zero degrees correctly', async () => {
  permissions.mockResolvedValue({ granted: true });
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  lastPosition.mockResolvedValue({ coords: { latitude: 12.345, longitude: 76.789 } });
  const request = jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({
    current: { temperature_2m: 0, weather_code: 0, is_day: 0 },
  })));
  await expect(useWeather()).resolves.toMatchObject({ degrees: 0, description: 'Clear night' });
  expect(request).toHaveBeenCalledWith(expect.stringContaining('latitude=12.3&longitude=76.8&'), expect.anything());
});
