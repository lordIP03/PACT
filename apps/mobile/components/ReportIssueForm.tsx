import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { GPS_RULES } from '@pact/shared';
import {
  getUnsyncedGpsPoints,
  markGpsPointsSynced,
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
      await stopBackgroundGpsTracking();
      const trailingPoints = await getUnsyncedGpsPoints(
        activitySessionId,
        GPS_RULES.MAX_BATCH_SIZE,
      );

      const res = await reportTechnicalIssueApi(accessToken, activitySessionId, {
        reason: reason.trim(),
        trackingStoppedAt: new Date().toISOString(),
        appEvents: [
          {
            event: 'user_reported_interruption',
            timestamp: new Date().toISOString(),
          },
        ],
        trailingPoints,
      });

      if (trailingPoints.length > 0) {
        await markGpsPointsSynced(
          activitySessionId,
          trailingPoints.map((p) => p.sequenceNumber),
        );
      }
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
      <Text style={styles.title}>Report Technical Interruption</Text>
      <Text style={styles.body}>
        If GPS stopped or the app closed unexpectedly, report it within 24 hours.
        Your recorded route and stake will be held for manual review.
      </Text>

      <TextInput
        style={styles.input}
        multiline
        numberOfLines={4}
        value={reason}
        onChangeText={setReason}
        placeholder="Describe what happened (e.g. phone rebooted at 15 min, GPS froze)..."
        placeholderTextColor="rgba(23, 63, 53, 0.45)"
      />

      {error && <Text style={styles.errorText}>{error}</Text>}

      <TouchableOpacity
        style={[styles.button, submitting && styles.buttonDisabled]}
        disabled={submitting}
        onPress={() => void handleSubmit()}
      >
        {submitting ? (
          <ActivityIndicator color="#F2EBDD" />
        ) : (
          <Text style={styles.buttonText}>Submit Interruption Report</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(23, 63, 53, 0.14)',
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#173F35',
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: '#173F35',
    opacity: 0.8,
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(23, 63, 53, 0.25)',
    borderRadius: 8,
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
    color: '#173F35',
    backgroundColor: '#F2EBDD',
    fontSize: 15,
  },
  errorText: {
    color: '#9A4B16',
    fontSize: 13,
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#D18A52',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
