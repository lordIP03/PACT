import { createThemedStyles } from '@/constants/ui';
import { AppState, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { WeatherDetails } from './WeatherDetails';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';

const refreshInterval = 15 * 60 * 1000;

function condition(code: number, daytime: boolean) {
  if (code === 0 || code === 1) return daytime ? ['☀️', 'Sunny'] : ['🌙', 'Clear night'];
  if (code === 2) return [daytime ? '⛅' : '☁️', 'Partly cloudy'];
  if (code === 3) return ['☁️', 'Overcast'];
  if (code === 45 || code === 48) return ['🌫️', 'Fog'];
  if ([95, 96, 99].includes(code)) return ['⛈️', 'Thunderstorms'];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ['❄️', 'Snow'];
  if ([51, 53, 55, 56, 57].includes(code)) return ['🌦️', 'Drizzle'];
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return ['🌧️', 'Rain'];
  return null;
}

async function currentWeather(signal: AbortSignal) {
  if (AppState.currentState !== 'active') return null;
  const permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted) return permission.canAskAgain ? 'permission' as const : 'settings' as const;
  if (signal.aborted || !(await Location.hasServicesEnabledAsync())) return 'services' as const;

  const position = await Location.getLastKnownPositionAsync({ maxAge: refreshInterval })
    ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
  if (signal.aborted || AppState.currentState !== 'active') return null;

  const { latitude, longitude } = position.coords;
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${latitude.toFixed(1)}&longitude=${longitude.toFixed(1)}`
    + '&current=temperature_2m,weather_code,is_day&temperature_unit=celsius';
  const response = await fetch(url, { signal });
  if (!response.ok) return null;
  const { current } = await response.json();
  if (!Number.isFinite(current?.temperature_2m)) return null;
  const weather = condition(current.weather_code, current.is_day === 1);
  if (!weather) return null;
  return { icon: weather[0], description: weather[1], degrees: Math.round(current.temperature_2m) };
}

export function useWeather(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['local-weather'],
    queryFn: ({ signal }) => currentWeather(signal),
    staleTime: query => query.state.data && typeof query.state.data === 'object' ? refreshInterval : 0,
    refetchInterval: refreshInterval,
    retry: false,
  });
}

export function WeatherChip() {
  const { styles } = useStyles();
  const [open, setOpen] = useState(false);
  const focused = useIsFocused();
  const query = useWeather(focused);
  const { data, refetch } = query;
  useEffect(() => {
    if (!focused) return;
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refetch({ cancelRefetch: false });
    });
    return () => listener.remove();
  }, [focused, refetch]);
  const weather = typeof data === 'object' && data;

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={weather ? `${weather.description}, ${weather.degrees} degrees Celsius. Open weather` : 'Open weather'}
        hitSlop={8}
        onPress={() => setOpen(true)}
        style={styles.chip}
      >
        <Text style={styles.text}>{weather ? `${weather.icon} ${weather.degrees}°C` : 'Weather'}</Text>
      </TouchableOpacity>
      {open && <WeatherDetails query={query} onClose={() => setOpen(false)} />}
    </>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  chip: { backgroundColor: colors.surface, borderRadius: 18, paddingVertical: 5, paddingHorizontal: 9 },
  text: { color: colors.text, fontSize: 13, fontWeight: '700' },
}));
