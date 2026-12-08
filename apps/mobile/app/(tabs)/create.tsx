import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  COMMITMENT_RULES,
  PAISE_PER_RUPEE,
  calculateCancellationDeadline,
  calculateLatestStartAt,
  calculateMinimumDurationSeconds,
} from '@pact/shared';
import { useAuth } from '@/features/auth/AuthContext';
import { createCommitmentApi, getWalletApi } from '@/services/apiClient';
import { COLORS, formatDateTime, formatRupees } from '@/constants/theme';

const createSchema = z.object({
  startOffsetMinutes: z.coerce.number().int().min(1).max(60 * 24 * 14),
  plannedDurationMinutes: z.coerce.number().int().min(1).max(360),
  stakeRupees: z.coerce
    .number()
    .int('Enter a whole rupee amount')
    .min(COMMITMENT_RULES.MINIMUM_STAKE_PAISE / PAISE_PER_RUPEE, 'Minimum stake is ₹10'),
  rulesAccepted: z.boolean().refine((v) => v === true, {
    message: 'You must accept the rules before confirming.',
  }),
});

type CreateFormValues = z.infer<typeof createSchema>;

export default function CreateCommitmentScreen() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const timezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    [],
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const walletQuery = useQuery({
    queryKey: ['wallet'],
    queryFn: () => getWalletApi(accessToken!),
    enabled: Boolean(accessToken),
  });

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateFormValues>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      startOffsetMinutes: 180, // 3 hours from now (cancellable before 2h cutoff)
      plannedDurationMinutes: 30,
      stakeRupees: 50,
      rulesAccepted: false,
    },
  });

  const startOffsetMinutes = watch('startOffsetMinutes');
  const plannedDurationMinutes = watch('plannedDurationMinutes');
  const stakeRupees = watch('stakeRupees');

  const preview = useMemo(() => {
    const mins = Number(startOffsetMinutes) || 180;
    const durationMins = Number(plannedDurationMinutes) || 30;
    const start = new Date(Date.now() + mins * 60 * 1000);
    const cancelCutoff = calculateCancellationDeadline(start);
    const latestStart = calculateLatestStartAt(start);
    const minDurationSecs = calculateMinimumDurationSeconds(durationMins * 60);
    const locksImmediately = Date.now() >= cancelCutoff.getTime();
    return { start, cancelCutoff, latestStart, minDurationSecs, locksImmediately };
  }, [startOffsetMinutes, plannedDurationMinutes]);

  const mutation = useMutation({
    mutationFn: (values: CreateFormValues) => {
      const scheduledStart = new Date(
        Date.now() + values.startOffsetMinutes * 60 * 1000,
      );
      return createCommitmentApi(accessToken!, {
        activityType: 'running',
        scheduledStartAt: scheduledStart.toISOString(),
        timezone,
        plannedDurationMinutes: values.plannedDurationMinutes,
        stakeAmountPaise: values.stakeRupees * PAISE_PER_RUPEE,
        rulesAccepted: true,
        idempotencyKey: `mob-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['commitments'] });
      router.replace('/(tabs)');
    },
    onError: (err) => {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to create commitment.',
      );
    },
  });

  const onSubmit = (values: CreateFormValues) => {
    setSubmitError(null);
    mutation.mutate(values);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.topInfo}>
        <Text style={styles.topLabel}>Activity Type: Running (MVP)</Text>
        <Text style={styles.topSub}>
          Available:{' '}
          {walletQuery.data
            ? formatRupees(walletQuery.data.availableBalancePaise)
            : '—'}{' '}
          · Timezone: {timezone}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>When will you run? (minutes from now)</Text>
        <View style={styles.chipRow}>
          {[
            { label: 'In 2 min', mins: 2 },
            { label: 'In 3 hrs', mins: 180 },
            { label: 'In 12 hrs', mins: 720 },
            { label: 'In 24 hrs', mins: 1440 },
          ].map((preset) => (
            <TouchableOpacity
              key={preset.mins}
              style={[
                styles.chip,
                Number(startOffsetMinutes) === preset.mins && styles.chipActive,
              ]}
              onPress={() => setValue('startOffsetMinutes', preset.mins)}
            >
              <Text
                style={[
                  styles.chipText,
                  Number(startOffsetMinutes) === preset.mins &&
                    styles.chipTextActive,
                ]}
              >
                {preset.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Controller
          control={control}
          name="startOffsetMinutes"
          render={({ field: { onChange, value } }) => (
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={String(value)}
              onChangeText={onChange}
              placeholder="Minutes from now"
            />
          )}
        />
        {errors.startOffsetMinutes && (
          <Text style={styles.errorText}>{errors.startOffsetMinutes.message}</Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Planned Duration (minutes)</Text>
        <View style={styles.chipRow}>
          {[15, 30, 45, 60, 90].map((mins) => (
            <TouchableOpacity
              key={mins}
              style={[
                styles.chip,
                Number(plannedDurationMinutes) === mins && styles.chipActive,
              ]}
              onPress={() => setValue('plannedDurationMinutes', mins)}
            >
              <Text
                style={[
                  styles.chipText,
                  Number(plannedDurationMinutes) === mins &&
                    styles.chipTextActive,
                ]}
              >
                {mins}m
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Controller
          control={control}
          name="plannedDurationMinutes"
          render={({ field: { onChange, value } }) => (
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={String(value)}
              onChangeText={onChange}
            />
          )}
        />
        {errors.plannedDurationMinutes && (
          <Text style={styles.errorText}>
            {errors.plannedDurationMinutes.message}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Simulated Stake (₹10 minimum)</Text>
        <View style={styles.chipRow}>
          {[10, 50, 100, 250].map((amt) => (
            <TouchableOpacity
              key={amt}
              style={[
                styles.chip,
                Number(stakeRupees) === amt && styles.chipActive,
              ]}
              onPress={() => setValue('stakeRupees', amt)}
            >
              <Text
                style={[
                  styles.chipText,
                  Number(stakeRupees) === amt && styles.chipTextActive,
                ]}
              >
                ₹{amt}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Controller
          control={control}
          name="stakeRupees"
          render={({ field: { onChange, value } }) => (
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={String(value)}
              onChangeText={onChange}
            />
          )}
        />
        {errors.stakeRupees && (
          <Text style={styles.errorText}>{errors.stakeRupees.message}</Text>
        )}
      </View>

      <View style={styles.rulesCard}>
        <Text style={styles.rulesTitle}>Commitment Terms Summary</Text>
        <Text style={styles.ruleLine}>
          • Scheduled start: {formatDateTime(preview.start.toISOString(), timezone)}
        </Text>
        <Text style={styles.ruleLine}>
          • Latest eligible start (+20 min grace):{' '}
          {formatDateTime(preview.latestStart.toISOString(), timezone)}
        </Text>
        <Text style={styles.ruleLine}>
          • Minimum duration (75%): {(preview.minDurationSecs / 60).toFixed(1)} min
        </Text>
        <Text style={styles.ruleLine}>• Minimum GPS distance: 1.0 km</Text>
        <Text style={styles.ruleLine}>
          • Cancellation cutoff (2h prior):{' '}
          {preview.locksImmediately
            ? 'Locked immediately (within 2h of start)'
            : formatDateTime(preview.cancelCutoff.toISOString(), timezone)}
        </Text>
        <Text style={styles.ruleLine}>
          • Success: 100% stake returned · Failure: 100% allocated to simulated charity
        </Text>
      </View>

      <Controller
        control={control}
        name="rulesAccepted"
        render={({ field: { onChange, value } }) => (
          <TouchableOpacity
            style={styles.acceptRow}
            onPress={() => onChange(!value)}
          >
            <Switch
              value={value}
              onValueChange={onChange}
              trackColor={{ false: '#CBD5E1', true: COLORS.forest }}
              thumbColor={value ? COLORS.amber : '#F4F4F5'}
            />
            <Text style={styles.acceptText}>
              I understand and accept the start grace window, 75% duration, 1 km
              distance, and charity forfeiture rules.
            </Text>
          </TouchableOpacity>
        )}
      />
      {errors.rulesAccepted && (
        <Text style={styles.errorText}>{errors.rulesAccepted.message}</Text>
      )}
      {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}

      <TouchableOpacity
        style={styles.primaryBtn}
        disabled={mutation.isPending}
        onPress={handleSubmit(onSubmit)}
      >
        {mutation.isPending ? (
          <ActivityIndicator color={COLORS.ivory} />
        ) : (
          <Text style={styles.primaryBtnText}>
            Lock ₹{Number(stakeRupees) || 0} Simulated Stake
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.ivory },
  content: { padding: 20, gap: 18, paddingBottom: 40 },
  topInfo: {
    backgroundColor: COLORS.white,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  topLabel: { fontSize: 15, fontWeight: '800', color: COLORS.forest },
  topSub: { fontSize: 13, color: COLORS.forestMuted },
  section: { gap: 8 },
  label: { fontSize: 14, fontWeight: '700', color: COLORS.forest },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  chipActive: { backgroundColor: COLORS.forest, borderColor: COLORS.forest },
  chipText: { fontSize: 13, fontWeight: '700', color: COLORS.forest },
  chipTextActive: { color: COLORS.ivory },
  input: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.forest,
  },
  rulesCard: {
    backgroundColor: COLORS.forest,
    borderRadius: 14,
    padding: 18,
    gap: 6,
  },
  rulesTitle: {
    color: COLORS.amber,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  ruleLine: { color: COLORS.ivory, fontSize: 13, lineHeight: 19 },
  acceptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  acceptText: { flex: 1, fontSize: 13, color: COLORS.forest, lineHeight: 18 },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: COLORS.forest,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.ivory, fontSize: 16, fontWeight: '800' },
});
