import { createThemedStyles } from '@/constants/ui';
import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { flushSessionGpsPoints } from '@/services/gpsSync';
import {
  getLocalActiveSession,
  updateLocalSessionStatus,
} from '@/storage/gpsDatabase';
import { reportTechnicalIssueApi } from '@/services/apiClient';
import { stopBackgroundGpsTracking } from '@/services/backgroundLocation';

interface ReportIssueFormProps {
  activitySessionId: string;
  accessToken: string | null;
  onSubmitted?: (reportId: string) => void;
}

export function ReportIssueForm({
  activitySessionId,
  accessToken,
  onSubmitted,
}: ReportIssueFormProps) {
  const { styles, colors, scheme } = useStyles();
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!accessToken) {
      setError('Please sign in to submit a technical interruption report.');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Please describe what happened (at least 5 characters).');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const active = await getLocalActiveSession();
      if (active?.sessionId === activitySessionId) {
        await stopBackgroundGpsTracking();
      }
      await flushSessionGpsPoints(activitySessionId, accessToken);

      const res = await reportTechnicalIssueApi(accessToken, activitySessionId, {
        reason: reason.trim(),
        appEvents: [
          {
            event: 'user_reported_interruption',
            timestamp: new Date().toISOString(),
          },
        ],
      });

      await updateLocalSessionStatus(activitySessionId, 'interrupted');

      setSubmittedMessage(
        'Report submitted. Your stake is held safely while the PACT team reviews your activity.',
      );
      onSubmitted?.(res.report.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit technical report.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedMessage) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Under Review</Text>
        <Text style={styles.body}>{submittedMessage}</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>What happened?</Text>
      <Text style={styles.body}>
        If GPS stopped or the app closed unexpectedly, report it within 24 hours.
        Your recorded route and stake will be held for manual review.
      </Text>

      <TextInput
        keyboardAppearance={scheme}
        style={styles.input}
        multiline
        numberOfLines={4}
        value={reason}
        onChangeText={setReason}
        placeholder="Describe what happened (e.g. phone rebooted at 15 min, GPS froze)..."
        placeholderTextColor={colors.muted}
        accessibilityLabel="Describe the interruption"
      />

      {error && <Text style={styles.errorText}>{error}</Text>}

      <TouchableOpacity
        style={[styles.button, submitting && styles.buttonDisabled]}
        disabled={submitting}
        onPress={() => void handleSubmit()}
      >
        {submitting ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={styles.buttonText}>Send report</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  card: ui.card,
  title: ui.heading,
  body: ui.body,
  input: { ...ui.input, minHeight: 140, backgroundColor: colors.background, textAlignVertical: 'top' },
  errorText: ui.error,
  button: ui.button,
  buttonDisabled: { opacity: 0.65 },
  buttonText: ui.buttonText,
}));
