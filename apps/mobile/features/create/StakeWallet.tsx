import { useRef, useState } from 'react';
import {
  ActivityIndicator, Keyboard, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { WalletSummary } from '@pact/shared';
import { createThemedStyles } from '@/constants/ui';
import { formatRupees } from '@/constants/theme';
import { demoTopupApi } from '@/services/apiClient';

type Props = {
  token: string;
  wallet?: WalletSummary;
  stake: number | null;
  loading: boolean;
  retry: () => void;
};

export function StakeWallet({ token, wallet, stake, loading, retry }: Props) {
  const { styles: s, colors, ui, scheme } = useStyles();
  const client = useQueryClient();
  const [step, setStep] = useState<'amount' | 'review' | null>(null);
  const [amount, setAmount] = useState('');
  const [notice, setNotice] = useState('');
  const attempt = useRef<{ amount: number; key: string } | null>(null);
  const sending = useRef(false);
  const remaining = wallet && stake != null ? wallet.availableBalancePaise - stake : null;

  const topup = useMutation({
    mutationFn: (payment: { amount: number; key: string }) => demoTopupApi(token, payment.amount, payment.key),
    onSuccess: (result) => {
      attempt.current = null;
      setStep(null);
      setAmount('');
      setNotice(result.notice);
      client.setQueryData(['wallet'], result.newBalance);
      void client.invalidateQueries({ queryKey: ['wallet'] });
      void client.invalidateQueries({ queryKey: ['wallet-transactions'] });
    },
    onSettled: () => { sending.current = false; },
    onError: error => setNotice(error.message || 'Demo top-up failed.'),
  });

  function proceed() {
    if (sending.current) return;
    setNotice('');
    if (step === 'review' && attempt.current) {
      sending.current = true;
      topup.mutate(attempt.current);
      return;
    }
    const rupees = Number(amount);
    if (!/^\d+$/.test(amount.trim()) || rupees < 1 || rupees > 10000) {
      setNotice('Enter a whole number from ₹1 to ₹10,000.');
      return;
    }
    Keyboard.dismiss();
    if (attempt.current?.amount !== rupees) {
      attempt.current = { amount: rupees, key: `mob-topup-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    }
    setStep('review');
  }

  function back() {
    if (sending.current) return;
    setNotice('');
    if (step === 'review') setStep('amount');
    else {
      Keyboard.dismiss();
      setAmount('');
      attempt.current = null;
      setStep(null);
    }
  }

  return (
    <View style={s.card}>
      <View style={ui.row}>
        <Text style={s.title}>Demo wallet</Text>
        <TouchableOpacity accessibilityRole="button" style={s.add} onPress={() => {
          Keyboard.dismiss();
          setNotice('');
          setStep('amount');
        }}>
          <Text style={s.addText}>+ Add money</Text>
        </TouchableOpacity>
      </View>
      {wallet ? (
        <>
          <View style={ui.row}>
            <Text style={s.label}>Available</Text>
            <Text style={s.money}>{formatRupees(wallet.availableBalancePaise)}</Text>
          </View>
          <View style={ui.row}>
            <Text style={s.label}>Already committed</Text>
            <Text style={s.money}>{formatRupees(wallet.lockedBalancePaise)}</Text>
          </View>
          {remaining != null && <View style={s.after}>
            <Text style={s.label}>{remaining < 0 ? 'Top-up needed' : 'After this pact'}</Text>
            <Text style={[s.money, { color: remaining < 0 ? colors.peach : colors.lime }]}>
              {formatRupees(Math.abs(remaining))}
            </Text>
          </View>}
        </>
      ) : loading ? <ActivityIndicator color={colors.lime} /> : (
        <TouchableOpacity accessibilityRole="button" onPress={retry} style={s.link}>
          <Text style={s.money}>Couldn’t load wallet. Tap to retry.</Text>
        </TouchableOpacity>
      )}
      {!step && notice ? <Text accessibilityLiveRegion="polite" style={s.label}>{notice}</Text> : null}
      {step && (
        <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={back}>
          <ScrollView style={ui.page} contentContainerStyle={s.modal}
            automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={ui.title}>
              {step === 'review' ? 'Review demo payment' : 'Add money'}
            </Text>
            {step === 'review' ? (
              <View style={ui.hero}>
                <Text style={ui.eyebrow}>DEMO WALLET</Text>
                <Text style={s.title}>+₹{attempt.current?.amount}</Text>
              </View>
            ) : (
              <TextInput autoFocus keyboardAppearance={scheme} placeholderTextColor={colors.muted}
                accessibilityLabel="Wallet top-up amount in rupees" keyboardType="number-pad"
                placeholder="₹1 to ₹10,000" style={ui.input} value={amount}
                onChangeText={value => { setAmount(value); setNotice(''); }} />
            )}
            <Text style={ui.body}>Demo funds only. No real money or payment details are involved.</Text>
            {notice ? <Text accessibilityLiveRegion="polite" style={ui.error}>{notice}</Text> : null}
            <TouchableOpacity accessibilityRole="button" disabled={topup.isPending} style={ui.button}
              accessibilityState={{ busy: topup.isPending, disabled: topup.isPending }} onPress={proceed}>
              <Text style={ui.buttonText}>
                {step === 'amount' ? 'Review top-up' : topup.isPending ? 'Crediting wallet…' : 'Confirm simulated payment'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" disabled={topup.isPending} style={s.link} onPress={back}>
              <Text style={ui.heading}>{step === 'review' ? 'Back to amount' : 'Cancel'}</Text>
            </TouchableOpacity>
          </ScrollView>
        </Modal>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  card: { ...ui.hero, gap: 9, paddingTop: 12 },
  title: { ...ui.heading, color: colors.onHero },
  label: { ...ui.body, color: colors.heroMuted },
  money: { color: colors.onHero, fontWeight: '700', fontSize: 16, fontVariant: ['tabular-nums'] },
  after: { ...ui.row, borderTopWidth: 1, borderColor: '#476C61', paddingTop: 12, marginTop: 4 },
  add: { minHeight: 44, justifyContent: 'center' },
  addText: { color: colors.lime, fontSize: 15, fontWeight: '700' },
  link: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  modal: { ...ui.content, paddingTop: 42, gap: 20 },
}));
