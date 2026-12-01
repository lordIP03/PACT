import { ScrollView, StyleSheet } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { ReportIssueForm } from '@/components/ReportIssueForm';

export default function ReportIssueScreen() {
  const { id, token } = useLocalSearchParams<{ id: string; token?: string }>();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Stack.Screen options={{ title: 'Report Technical Issue' }} />
      {id ? (
        <ReportIssueForm
          activitySessionId={id}
          accessToken={token ?? null}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2EBDD',
  },
  content: {
    padding: 20,
  },
});
