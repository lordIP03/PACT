import { ScrollView, StyleSheet } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ReportIssueForm } from '@/components/ReportIssueForm';
import { useAuth } from '@/features/auth/AuthContext';
import { COLORS } from '@/constants/theme';

export default function ReportIssueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accessToken } = useAuth();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Stack.Screen options={{ title: 'Report Technical Issue' }} />
      {id ? (
        <ReportIssueForm
          activitySessionId={id}
          accessToken={accessToken}
          onSubmitted={() => router.replace(`/activity/result/${id}` as never)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  content: {
    padding: 20,
  },
});
