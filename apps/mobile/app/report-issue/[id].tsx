import { ScrollView, StyleSheet } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ReportIssueForm } from '@/components/ReportIssueForm';
import { useAuth } from '@/features/auth/AuthContext';
import { COLORS } from '@/constants/theme';

export default function ReportIssueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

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
          onSubmitted={() => {
            void queryClient.invalidateQueries({ queryKey: ['activity', id] });
            void queryClient.invalidateQueries({ queryKey: ['commitments'] });
            router.replace(`/activity/result/${id}` as never);
          }}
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
