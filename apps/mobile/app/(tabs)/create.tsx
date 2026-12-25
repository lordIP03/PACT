import { createThemedStyles } from '@/constants/ui';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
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
import { createCommitmentApi, demoTopupApi, getWalletApi } from '@/services/apiClient';
import { formatDateTime, formatRupees } from '@/constants/theme';

const createSchema = z.object({
  startOffsetMinutes: z.coerce.number().int().min(1).max(60 * 24 * 14),
  plannedDurationMinutes: z.coerce.number().int().min(1).max(360),
  stakeRupees: z.coerce
    .number()
    .int('Enter a whole number for the stake (₹).')
    .min(COMMITMENT_RULES.MINIMUM_STAKE_PAISE / PAISE_PER_RUPEE, 'Minimum stake is ₹10'),
  rulesAccepted: z.boolean().refine((v) => v === true, {
    message: 'You must accept the rules before confirming.',
  }),
});

type CreateFormValues = z.infer<typeof createSchema>;

export default function CreateCommitmentScreen() {
  const { styles, colors, ui, scheme } = useStyles();
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const timezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    [],
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [topupAmount, setTopupAmount] = useState('');
  const [topupNotice, setTopupNotice] = useState('');
  const [step, setStep] = useState<'amount' | 'review' | null>(null);
  const attempt = useRef<{ amount: number; key: string } | null>(null);
  const sending = useRef(false);

  const topup = useMutation({
    mutationFn: ({ amount, key }: { amount: number; key: string }) =>
      demoTopupApi(accessToken!, amount, key),
    onSuccess: (result) => {
      attempt.current = null;
      setStep(null);
      setTopupAmount('');
      setTopupNotice(result.notice);
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] });
    },
    onSettled: () => { sending.current = false; },
    onError: (err) => setTopupNotice(err instanceof Error ? err.message : 'Demo top-up failed.'),
  });

  function addFunds() {
    const amount = Number(topupAmount.trim());
    if (!/^\d+$/.test(topupAmount.trim()) || amount < 1 || amount > 10000) {
      setTopupNotice('Enter a whole number from ₹1 to ₹10,000.');
      return;
    }
    setTopupNotice('');
    Keyboard.dismiss();
    if (attempt.current?.amount !== amount) {
      attempt.current = { amount, key: `mob-topup-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    }
    setStep('review');
  }

  function confirmTopup() {
    if (sending.current || !attempt.current || !accessToken || step !== 'review') return;
    sending.current = true;
    setTopupNotice('');
    topup.mutate(attempt.current);
  }

  function goBack() {
    if (sending.current) return;
    setTopupNotice('');
    if (step === 'review') {
      setStep('amount');
    } else {
      Keyboard.dismiss();
      setTopupAmount('');
      attempt.current = null;
      setStep(null);
    }
  }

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
    const offset = Number(startOffsetMinutes);
    const mins = offset >= 1 && offset <= 60 * 24 * 14 ? offset : 180;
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
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.topInfo}>
        <View pointerEvents="none" accessible={false} style={styles.track}>
          {[0, 10, 20, 30].map(inset => (
            <View key={inset} style={[styles.lane, { top: inset, bottom: inset, left: inset, right: inset }]} />
          ))}
        </View>
        <Text style={ui.eyebrow}>RUNNING</Text>
        <Text style={styles.topLabel}>{formatDateTime(preview.start.toISOString(), timezone)}</Text>
        <Text style={styles.topSub}>{timezone}</Text>
        <View style={styles.walletRow}>
          <View>
            <Text style={styles.topSub}>Demo balance</Text>
            <Text style={styles.balance}>
              {walletQuery.data ? formatRupees(walletQuery.data.availableBalancePaise) : '—'}
            </Text>
          </View>
          <TouchableOpacity accessibilityRole="button" style={styles.addMoney} disabled={!accessToken}
            onPress={() => { setTopupNotice(''); setStep('amount'); }}>
            <Text style={[styles.chipText, { color: colors.onLime }]}>Add money</Text>
          </TouchableOpacity>
        </View>
      </View>
      {!step && topupNotice ? <Text accessibilityLiveRegion="polite" style={styles.unit}>{topupNotice}</Text> : null}

      <Modal visible={step !== null} presentationStyle="pageSheet" animationType="slide" onRequestClose={goBack}>
        <ScrollView style={styles.container} contentContainerStyle={styles.modalContent}
          automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          <Text style={styles.chipText}>WALLET SIMULATION</Text>
          <Text accessibilityRole="header" style={ui.title}>
            {step === 'review' ? 'Review demo payment' : 'Add money'}
          </Text>
          {step === 'review' ? (
            <View style={ui.hero}>
              <Text style={ui.eyebrow}>PACT WALLET</Text>
              <Text style={styles.payment}>+₹{attempt.current?.amount}</Text>
              <Text style={styles.topSub}>Simulated credit</Text>
            </View>
          ) : (
            <View style={styles.field}>
              <TextInput keyboardAppearance={scheme} placeholderTextColor={colors.muted} accessibilityLabel="Wallet top-up amount in rupees" keyboardType="number-pad"
                placeholder="1 to 10,000" style={styles.input} value={topupAmount}
                onChangeText={(value) => { setTopupAmount(value); setTopupNotice(''); }} />
              <Text style={styles.unit}>₹</Text>
            </View>
          )}
          <Text style={styles.unit}>Demo funds only. No payment details or real money are involved.</Text>
          {topupNotice ? <Text accessibilityLiveRegion="polite" style={styles.errorText}>{topupNotice}</Text> : null}
          <TouchableOpacity accessibilityRole="button" disabled={topup.isPending || !accessToken}
            accessibilityState={{ busy: topup.isPending, disabled: topup.isPending || !accessToken }}
            style={styles.primaryBtn} onPress={step === 'review' ? confirmTopup : addFunds}>
            <Text style={styles.primaryBtnText}>
              {step === 'amount' ? 'Add to wallet' : topup.isPending ? 'Crediting wallet…' : 'Confirm simulated payment'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={topup.isPending} style={styles.back} onPress={goBack}>
            <Text style={styles.chipText}>{step === 'review' ? 'Back to amount' : 'Cancel'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </Modal>

      <View style={styles.section}>
        <Text style={styles.label}>Start in</Text>
        <Controller
          control={control}
          name="startOffsetMinutes"
          render={({ field: { onChange, onBlur, ref, value } }) => (
            <View style={styles.field}>
              <TextInput keyboardAppearance={scheme} placeholderTextColor={colors.muted}
                ref={ref}
                onBlur={onBlur}
                accessibilityLabel="Start time in minutes from now"
                style={styles.input}
                keyboardType="number-pad"
                value={String(value)}
                onChangeText={onChange}
                placeholder="0"
              />
              <Text style={styles.unit}>minutes from now</Text>
            </View>
          )}
        />
        <View style={styles.chipRow}>
          {[
            { label: '2 min', mins: 2 },
            { label: '3 hr', mins: 180 },
            { label: '12 hr', mins: 720 },
            { label: '24 hr', mins: 1440 },
          ].map((preset) => (
            <TouchableOpacity
              key={preset.mins}
              style={[
                styles.chip,
                Number(startOffsetMinutes) === preset.mins && styles.chipActive,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: Number(startOffsetMinutes) === preset.mins }}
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
        {errors.startOffsetMinutes && (
          <Text style={styles.errorText}>{errors.startOffsetMinutes.message}</Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Run duration</Text>
        <Controller
          control={control}
          name="plannedDurationMinutes"
          render={({ field: { onChange, onBlur, ref, value } }) => (
            <View style={styles.field}>
              <TextInput keyboardAppearance={scheme} placeholderTextColor={colors.muted}
                ref={ref}
                onBlur={onBlur}
                accessibilityLabel="Run duration in minutes"
                style={styles.input}
                keyboardType="number-pad"
                value={String(value)}
                onChangeText={onChange}
              />
              <Text style={styles.unit}>minutes</Text>
            </View>
          )}
        />
        <View style={styles.chipRow}>
          {[15, 30, 45, 60, 90].map((mins) => (
            <TouchableOpacity
              key={mins}
              accessibilityLabel={`${mins} minutes`}
              style={[
                styles.chip,
                styles.durationChip,
                Number(plannedDurationMinutes) === mins && styles.chipActive,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: Number(plannedDurationMinutes) === mins }}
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
        {errors.plannedDurationMinutes && (
          <Text style={styles.errorText}>
            {errors.plannedDurationMinutes.message}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Simulated stake · ₹10 min</Text>
        <Controller
          control={control}
          name="stakeRupees"
          render={({ field: { onChange, onBlur, ref, value } }) => (
            <View style={styles.field}>
              <TextInput keyboardAppearance={scheme} placeholderTextColor={colors.muted}
                ref={ref}
                onBlur={onBlur}
                accessibilityLabel="Simulated stake in rupees"
                style={styles.input}
                keyboardType="number-pad"
                value={String(value)}
                onChangeText={onChange}
              />
              <Text style={styles.unit}>₹</Text>
            </View>
          )}
        />
        <View style={styles.chipRow}>
          {[10, 50, 100, 250].map((amt) => (
            <TouchableOpacity
              key={amt}
              style={[
                styles.chip,
                Number(stakeRupees) === amt && styles.chipActive,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: Number(stakeRupees) === amt }}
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
        {errors.stakeRupees && (
          <Text style={styles.errorText}>{errors.stakeRupees.message}</Text>
        )}
      </View>

      <View style={ui.card}>
        <Text style={ui.heading}>Your pact terms</Text>
        {[
          ['Scheduled start', formatDateTime(preview.start.toISOString(), timezone)],
          ['Start by (+20 min)', formatDateTime(preview.latestStart.toISOString(), timezone)],
          ['Minimum time (75%)', (preview.minDurationSecs / 60).toFixed(1) + ' min'],
          ['GPS distance', 'At least 1 km'],
          ['Cancel before (2h prior)', preview.locksImmediately
            ? 'Locks immediately'
            : formatDateTime(preview.cancelCutoff.toISOString(), timezone)],
        ].map(([label, value]) => (
          <View key={label} style={styles.term}>
            <Text style={ui.body}>{label}</Text>
            <Text style={styles.termValue}>{value}</Text>
          </View>
        ))}
        <Text style={ui.body}>
          Meet the targets to get your full stake back. If you miss them, the full stake goes to simulated charity.
        </Text>
      </View>

      <Controller
        control={control}
        name="rulesAccepted"
        render={({ field: { onChange, value } }) => (
          <TouchableOpacity
            style={styles.acceptRow}
            accessibilityRole="switch"
            accessibilityState={{ checked: value }}
            onPress={() => onChange(!value)}
          >
            <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Switch
                value={value}
                trackColor={{ false: colors.muted, true: colors.hero }}
                thumbColor={value ? colors.lime : '#F4F4F5'}
              />
            </View>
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
        accessibilityRole="button"
        accessibilityState={{ disabled: mutation.isPending, busy: mutation.isPending }}
        accessibilityLabel={mutation.isPending ? 'Locking simulated stake' : undefined}
        disabled={mutation.isPending}
        onPress={handleSubmit(onSubmit)}
      >
        {mutation.isPending ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={styles.primaryBtnText}>
            Lock ₹{Number(stakeRupees) || 0} simulated stake
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  container: ui.page,
  content: ui.content,
  modalContent: { ...ui.content, paddingTop: 38, gap: 20 },
  payment: { ...ui.value, fontSize: 42, color: colors.onHero },
  back: { alignSelf: 'center', padding: 16 },
  topInfo: { ...ui.hero, gap: 6 },
  track: { position: 'absolute', right: -110, top: -48, width: 165, height: 200, transform: [{ rotate: '28deg' }] },
  lane: { position: 'absolute', borderRadius: 85, borderWidth: 3, borderColor: '#365C51' },
  topLabel: { ...ui.value, color: colors.onHero },
  topSub: { color: colors.heroMuted, fontSize: 14 },
  walletRow: { ...ui.row, paddingTop: 14, marginTop: 10, borderTopWidth: 1, borderColor: '#476C61' },
  balance: { color: colors.onHero, fontSize: 19, fontWeight: '700' },
  addMoney: { ...ui.button, minHeight: 46, backgroundColor: colors.lime },
  section: { ...ui.card, padding: 16 },
  label: ui.heading,
  field: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background,
    borderRadius: 16, paddingRight: 14, borderWidth: 1, borderColor: colors.border,
  },
  unit: { ...ui.body, flexShrink: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10, minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center',
    borderRadius: 24, backgroundColor: colors.background,
  },
  durationChip: { paddingHorizontal: 6 },
  chipActive: { backgroundColor: colors.hero },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
  chipTextActive: { color: colors.lime },
  input: { ...ui.input, flex: 1, minWidth: 72, fontWeight: '700', fontSize: 20, backgroundColor: 'transparent' },
  term: { ...ui.row, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingBottom: 12 },
  termValue: { fontSize: 14, color: colors.text, fontWeight: '700' },
  acceptRow: { ...ui.card, flexDirection: 'row', alignItems: 'center' },
  acceptText: { ...ui.body, flex: 1, color: colors.text },
  errorText: ui.error,
  primaryBtn: ui.button,
  primaryBtnText: ui.buttonText,
}));
