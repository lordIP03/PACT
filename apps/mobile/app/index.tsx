import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.logo}>PACT</Text>
        <Text style={styles.tagline}>Your word. Your commitment. Your money.</Text>
      </View>
      <TouchableOpacity
        style={styles.ctaButton}
        onPress={() => router.push('/(auth)/login')}
      >
        <Text style={styles.ctaText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2EBDD',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 80,
    paddingHorizontal: 24,
  },
  hero: {
    alignItems: 'center',
    gap: 16,
    marginTop: 60,
  },
  logo: {
    fontSize: 72,
    fontWeight: '900',
    color: '#173F35',
    letterSpacing: -2,
  },
  tagline: {
    fontSize: 16,
    color: '#173F35',
    opacity: 0.75,
    textAlign: 'center',
    maxWidth: 280,
  },
  ctaButton: {
    backgroundColor: '#173F35',
    paddingVertical: 18,
    paddingHorizontal: 48,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  ctaText: {
    color: '#F2EBDD',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
