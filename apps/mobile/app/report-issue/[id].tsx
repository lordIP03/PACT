import { useTheme } from '@/constants/ui';
import { ScrollView } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ReportIssueForm } from '@/components/ReportIssueForm';
import { useAuth } from '@/features/auth/AuthContext';

export default function ReportIssueScreen() {
  const { ui } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return (
    <ScrollView
      style={ui.page}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={ui.content}
    >
      <Stack.Screen options={{ title: 'Report an issue' }} />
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
