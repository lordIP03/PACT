import { useTheme } from '@/constants/ui';
import { useEffect, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import * as Location from 'expo-location';
import { useWeather } from '@/components/WeatherChip';

export default function WeatherScreen() {
  const { colors, ui } = useTheme();
  const focused = useIsFocused();
  const { data, isFetching, isError, refetch, dataUpdatedAt } = useWeather(focused);
  const [asking, setAsking] = useState(false);
  const weather = typeof data === 'object' && data;
  const busy = isFetching || asking;
  useEffect(() => {
    if (!focused) return;
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refetch({ cancelRefetch: false });
    });
    return () => listener.remove();
  }, [focused, refetch]);

  async function refresh() {
    try {
      if (data === 'settings') return await Linking.openSettings();
      if (data === 'services') return await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
      if (data === 'permission') {
        setAsking(true);
        await Location.requestForegroundPermissionsAsync();
      }
      await refetch();
    } catch {
      Alert.alert('Check location settings', 'Enable location on your phone and allow PACT to use it while open.');
    } finally {
      setAsking(false);
    }
  }

  const message = data === 'permission' ? 'Allow location while using PACT to see local weather.'
    : data === 'settings' ? 'Allow location for PACT in your phone settings.'
    : data === 'services' ? 'Turn on location services to see nearby conditions.'
    : busy ? 'Checking local conditions…' : 'Weather unavailable. Check your connection and try again.';
  return (
    <ScrollView style={ui.page} contentContainerStyle={ui.content}>
      <View style={ui.hero}>
        <Text style={ui.eyebrow}>LOCAL CONDITIONS</Text>
        {weather ? (
          <>
            <Text style={[ui.title, { color: colors.onHero, fontSize: 46 }]}>{weather.icon} {weather.degrees}°C</Text>
            <Text style={[ui.heading, { color: colors.onHero }]}>{weather.description}</Text>
            <Text style={{ color: colors.heroMuted }}>
              {isError ? 'Refresh failed. Last updated ' : 'Updated '}{new Date(dataUpdatedAt).toLocaleTimeString()}
            </Text>
          </>
        ) : <Text style={[ui.heading, { color: colors.onHero }]}>{message}</Text>}
      </View>
      <TouchableOpacity style={ui.button} accessibilityRole="button" disabled={busy} onPress={refresh}>
        <Text style={ui.buttonText}>{busy ? 'Checking…' : data === 'permission' ? 'Allow location'
          : data === 'settings' || data === 'services' ? 'Open settings' : weather ? 'Refresh weather' : 'Try again'}</Text>
      </TouchableOpacity>
      <Text style={ui.body}>PACT uses your approximate location for weather. Background access isn’t needed.</Text>
      <Text accessibilityRole="link" style={[ui.body, { textDecorationLine: 'underline' }]}
        onPress={() => void Linking.openURL('https://open-meteo.com/')}>Weather data by Open-Meteo</Text>
    </ScrollView>
  );
}
