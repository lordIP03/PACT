import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, AppState, BackHandler, Keyboard, KeyboardAvoidingView,
  Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { COMMITMENT_RULES } from '@pact/shared';
import { createThemedStyles } from '@/constants/ui';
import { useAuth } from '@/features/auth/AuthContext';
import { createCommitmentApi, getWalletApi } from '@/services/apiClient';
import { AmountPicker } from '@/features/create/AmountPicker';
import { goalRule, ReviewPact } from '@/features/create/ReviewPact';
import { StakeWallet } from '@/features/create/StakeWallet';
import { StartClock } from '@/features/create/StartClock';
import {
  initialClock, minKm, minStake, parseGoal, parseStake, resolveStart, startError,
  type ClockPart, type GoalMode,
} from '@/features/create/pact';

const pages = ['hour', 'minute', 'goal', 'stake', 'review'] as const;
type Page = typeof pages[number];
const titles = {
  hour: 'Set the hour', minute: 'Set the minute', goal: 'What’s your goal?',
  stake: 'What’s your stake?', review: 'Review your pact',
};
const actions = {
  hour: 'Choose minutes', minute: 'Continue', goal: 'Continue', stake: 'Review pact', review: 'Create pact',
};

export default function CreateCommitmentScreen() {
  const { accessToken } = useAuth();
  const [draft, setDraft] = useState(0);
  if (!accessToken) return null;
  return <NewPact key={draft} token={accessToken} onCreated={() => {
    setDraft(id => id + 1);
    router.replace('/(tabs)');
  }} />;
}

function NewPact({ token, onCreated }: { token: string; onCreated: () => void }) {
  const { styles: s, colors, ui } = useStyles();
  const client = useQueryClient();
  const [page, setPage] = useState<Page>('hour');
  const [now, setNow] = useState(() => new Date());
  const [clock, setClock] = useState(initialClock);
  const [scheduled, setScheduled] = useState<Date | null>(null);
  const [mode, setMode] = useState<GoalMode>('minutes');
  const [targets, setTargets] = useState({ minutes: '30', distance: '5' });
  const [amount, setAmount] = useState('50');
  const [accepted, setAccepted] = useState(false);
  const [frame, setFrame] = useState({ width: 340, height: 580 });
  const pending = useRef(false);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const transition = useRef(new Animated.Value(1)).current;
  const reduceMotion = useRef(true);

  const step = Math.max(1, pages.indexOf(page));
  const pickingTime = page === 'hour' || page === 'minute';
  const start = scheduled ?? resolveStart(clock, now);
  const timeError = startError(clock, start, now);
  const goal = parseGoal(mode, targets[mode]);
  const stake = parseStake(amount);
  const wallet = useQuery({
    queryKey: ['wallet'], queryFn: () => getWalletApi(token), enabled: !pickingTime,
  });
  const funded = stake != null && wallet.data != null && stake <= wallet.data.availableBalancePaise;

  const create = useMutation({
    mutationFn: (body: Parameters<typeof createCommitmentApi>[1]) => createCommitmentApi(token, body),
    onSuccess: result => {
      client.setQueryData(['wallet'], result.wallet);
      for (const key of ['wallet', 'wallet-transactions', 'commitments']) {
        void client.invalidateQueries({ queryKey: [key] });
      }
      onCreated();
    },
    onError: () => {
      pending.current = false;
      void client.invalidateQueries({ queryKey: ['wallet'] });
    },
  });

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => { reduceMotion.current = enabled; });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', enabled => {
      reduceMotion.current = enabled;
    });
    return () => listener.remove();
  }, []);

  useFocusEffect(useCallback(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 15000);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') tick();
    });
    return () => { clearInterval(timer); listener.remove(); };
  }, []));

  const resetError = create.reset;
  const go = useCallback((next: Page) => {
    if (pending.current) return;
    Keyboard.dismiss();
    resetError();
    setAccepted(false);
    setNow(new Date());
    if (next === 'hour' || next === 'minute') setScheduled(null);
    const switchDial = (next === 'hour' || next === 'minute') && pickingTime;
    if (!reduceMotion.current && !switchDial) {
      transition.setValue(0);
      Animated.timing(transition, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    }
    setPage(next);
  }, [pickingTime, resetError, transition]);

  const back = useCallback(() => {
    if (page === 'hour') return false;
    go(pages[pages.indexOf(page) - 1]);
    return true;
  }, [go, page]);

  useFocusEffect(useCallback(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', back);
    return () => listener.remove();
  }, [back]));

  const expired = !pickingTime && !!timeError;
  const needsFunds = page === 'review' && !funded;
  const disabled = create.isPending || (!expired && !needsFunds && (
    (page === 'minute' && !!timeError) || (page === 'goal' && !goal) ||
    (page === 'stake' && !funded) || (page === 'review' && !accepted)
  ));

  function advance() {
    if (pending.current || disabled) return;
    if (expired) {
      setClock({ ...clock, day: null });
      go('hour');
      return;
    }
    if (needsFunds) return go('stake');
    if (page === 'hour') return go('minute');
    if (startError(clock, start, new Date())) {
      setNow(new Date());
      return;
    }
    if (page === 'minute') {
      setScheduled(start);
      go('goal');
      return;
    }
    if (page === 'goal') return go('stake');
    if (page === 'stake') return go('review');
    if (!accepted || !goal || !stake || !funded) return;

    const payload = {
      activityType: 'running' as const,
      scheduledStartAt: start.toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      ...goal,
      stakeAmountPaise: stake,
      rulesAccepted: true as const,
    };
    const signature = JSON.stringify(payload);
    if (attempt.current?.payload !== signature) {
      attempt.current = { payload: signature, key: `mob-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    }
    pending.current = true;
    create.mutate({ ...payload, idempotencyKey: attempt.current.key });
  }

  const action = expired ? 'Choose a new time' : needsFunds ? 'Check wallet' : actions[page];
  const message = timeError ?? create.error?.message;
  const compact = frame.height < 530;
  const dialSize = Math.floor(Math.min(326, frame.width, Math.max(226, frame.height - (compact ? 217 : 258))));

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={ui.page}>
      <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.header}>
          {page !== 'hour' && (
            <TouchableOpacity style={s.back} accessibilityRole="button" accessibilityLabel="Back"
              onPress={back} disabled={create.isPending}>
              <Text style={s.arrow}>‹</Text>
            </TouchableOpacity>
          )}
          <Text style={s.brand}>New Pact</Text>
          <View style={s.progress} accessible accessibilityRole="progressbar" accessibilityLabel="Pact setup"
            accessibilityValue={{ min: 1, max: 4, now: step, text: `Step ${step} of 4` }}>
            {[1, 2, 3, 4].map(n => <View key={n} style={[s.bar, n <= step && s.filled]} />)}
          </View>
          <Text style={s.count}>{step} / 4</Text>
        </View>

        <ScrollView key={step} style={s.viewport} contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag" onLayout={({ nativeEvent: { layout } }) => {
            setFrame({ width: layout.width, height: layout.height });
          }}>
          <Animated.View style={[s.body, compact && s.compact, {
            opacity: transition, transform: [{ translateY: transition.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }]}>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={s.title}>{titles[page]}</Text>
            {pickingTime && (
              <StartClock size={dialSize} clock={clock} today={now} start={start}
                part={page as ClockPart} onPart={go} onChange={setClock} />
            )}
            {page === 'goal' && <>
              <View style={s.options}>
                {(['minutes', 'distance'] as const).map(option => (
                  <TouchableOpacity key={option} accessibilityRole="radio" accessibilityState={{ checked: option === mode }}
                    onPress={() => { Keyboard.dismiss(); setMode(option); }}
                    style={[s.option, option === mode && s.selected]}>
                    <Text style={[s.optionText, option === mode && s.activeText]}>
                      {option === 'minutes' ? 'Minutes' : 'Distance'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <AmountPicker kind={mode} value={targets[mode]} onChange={value => setTargets({ ...targets, [mode]: value })} />
              <Text style={[s.hint, !goal && ui.error]} accessibilityLiveRegion="polite">
                {goal ? goalRule(goal) : mode === 'minutes'
                  ? `Enter 1–${COMMITMENT_RULES.MAXIMUM_DURATION_MINUTES} whole minutes.`
                  : `Enter at least ${minKm} km with up to 3 decimal places.`}
              </Text>
            </>}
            {page === 'stake' && <>
              <AmountPicker kind="stake" value={amount} onChange={setAmount} />
              <Text style={[s.hint, !stake && ui.error]} accessibilityLiveRegion="polite">
                {stake ? `₹${minStake} minimum · Demo funds only` : `Enter at least ₹${minStake} in whole rupees.`}
              </Text>
              <StakeWallet token={token} wallet={wallet.data} stake={stake} loading={wallet.isPending}
                retry={() => void wallet.refetch()} />
            </>}
            {page === 'review' && goal && stake != null && (
              <ReviewPact start={start} now={now} goal={goal} stake={stake} accepted={accepted}
                disabled={create.isPending} onAccept={() => setAccepted(!accepted)} />
            )}
          </Animated.View>
        </ScrollView>

        <View style={s.footer}>
          {message && <Text accessibilityLiveRegion="polite" style={ui.error}>{message}</Text>}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ busy: create.isPending, disabled }}
            accessibilityLabel={create.isPending ? 'Creating pact' : action} disabled={disabled}
            onPress={advance} style={[ui.button, disabled && !create.isPending && s.disabled]}>
            {create.isPending ? <ActivityIndicator color={colors.onPrimary} />
              : <Text style={ui.buttonText}>{action}</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  container: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 520, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -12, marginRight: -6 },
  arrow: { fontSize: 34, lineHeight: 38, color: colors.text },
  brand: { ...ui.heading, fontSize: 22, fontWeight: '800', flexShrink: 1 },
  progress: { marginLeft: 'auto', flexDirection: 'row', gap: 4 },
  bar: { height: 5, width: 20, backgroundColor: colors.border, borderRadius: 5 },
  filled: { backgroundColor: colors.accent },
  count: { color: colors.muted, fontWeight: '700', fontSize: 13, fontVariant: ['tabular-nums'] },
  viewport: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
  body: { gap: 24, paddingVertical: 12 },
  compact: { gap: 12, paddingVertical: 4 },
  title: { ...ui.title, textAlign: 'center', fontSize: 28 },
  options: { flexDirection: 'row', backgroundColor: colors.surface, padding: 4, borderRadius: 28 },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 46 },
  optionText: { color: colors.muted, fontWeight: '700', fontSize: 16 },
  selected: { backgroundColor: colors.hero },
  activeText: { color: colors.lime },
  hint: { ...ui.body, textAlign: 'center', paddingHorizontal: 8 },
  footer: { gap: 10, paddingTop: 10, paddingBottom: 16 },
  disabled: { opacity: 0.42 },
}));
