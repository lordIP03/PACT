import { useTheme } from '@/constants/ui';
import { useState } from 'react';
import {
  Alert, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import * as Location from 'expo-location';
import type { useWeather } from './WeatherChip';

type Props = { query: ReturnType<typeof useWeather>; onClose: () => void };

export function WeatherDetails({ query, onClose }: Props) {
  const { colors, ui } = useTheme();
  const { data, isFetching, isError, refetch, dataUpdatedAt } = query;
  const [asking, setAsking] = useState(false);
  const weather = typeof data === 'object' && data;
  const busy = isFetching || asking;

  async function refresh() {
    try {
      if (data === 'settings') return await Linking.openSettings();
      if (data === 'services') {
        return Platform.OS === 'android'
          ? await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS')
          : await Linking.openSettings();
      }
      if (data === 'permission') {
        setAsking(true);
        await Location.requestForegroundPermissionsAsync();
      }
      await refetch({ cancelRefetch: false });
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
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.background }]} accessibilityViewIsModal>
          <View style={[ui.row, styles.header]}>
            <Text accessibilityRole="header" style={ui.heading}>Weather</Text>
            <TouchableOpacity accessibilityRole="button" onPress={onClose} style={styles.close}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={ui.content}>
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(9,31,26,0.48)' },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', maxHeight: '85%',
    borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  header: { paddingHorizontal: 20, paddingTop: 12 },
  close: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
});
