import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '@/constants/colors';
import { GlassButton } from '@/components/GlassButton';
import { GlassModalBackdrop, GlassModalSurface } from '@/components/GlassModalSurface';
import { InlineFeedback } from '@/components/InlineFeedback';
import type { Expense } from '@/context/AppContext';
import type { ExpensePairBalance, NetObligation } from '@/lib/expenseNetting';

const money = (cents: number) => `$${(Math.abs(cents) / 100).toFixed(2)}`;
export function ExpenseNetBalances({ pairs, expenses, people, scope, disabled, onSettle, onViewExpense, onRecorded }: {
  pairs: ExpensePairBalance[]; expenses: Expense[]; people: { id: string; name: string }[];
  scope: string; disabled: boolean;
  onSettle(personId: string, obligations: NetObligation[], anchorId: string): Promise<void>;
  onViewExpense(expense: Expense): void; onRecorded(message: string): void;
}) {
  const colors = useTheme();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [review, setReview] = useState<{ pair: ExpensePairBalance; scope: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const scopeRef = useRef(scope); scopeRef.current = scope;
  useEffect(() => { setReview(null); setError(null); setExpanded(null); }, [scope]);
  const text = { fontFamily: 'Inter_400Regular', color: colors.foreground };
  const muted = { ...text, color: colors.mutedForeground, fontSize: 14 };
  const strong = { ...text, fontFamily: 'Inter_600SemiBold', fontSize: 18 };
  const close = () => { if (!busyRef.current) { setReview(null); setError(null); } };
  const record = async () => {
    if (!review || busyRef.current || disabled || review.scope !== scopeRef.current) return;
    const submitted = review; busyRef.current = true; setBusy(true); setError(null);
    try {
      await onSettle(submitted.pair.personId, submitted.pair.obligations, submitted.pair.obligations[0].expenseId);
      if (scopeRef.current !== submitted.scope) return;
      setReview(null);
      onRecorded(submitted.pair.netCents === 0 ? 'Settled · Equal balances cancelled out' : `Payment recorded · ${money(submitted.pair.netCents)}`);
    } catch (err) { if (scopeRef.current === submitted.scope) setError(err instanceof Error ? err.message : 'Could not record this settlement. Please try again.'); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const selected = review?.scope === scope ? review.pair : null;
  const selectedName = people.find(person => person.id === selected?.personId)?.name ?? 'roommate';
  return <>
    {pairs.filter(pair => people.some(person => person.id === pair.personId)).length > 0 && <View style={{ gap: 12, marginBottom: 20 }}>
      <Text style={strong}>Settle up</Text>
      {pairs.filter(pair => people.some(person => person.id === pair.personId)).map(pair => {
        const name = people.find(person => person.id === pair.personId)!.name;
        const isExpanded = expanded === pair.personId;
        return <View key={pair.personId} style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 18, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><Text style={strong}>{name}</Text>{pair.owingCents > 0 && pair.owedCents > 0 && <Text style={muted}>Simplified</Text>}</View>
          <Text style={text}>{pair.netCents > 0 ? `${name} owes you ${money(pair.netCents)}` : pair.netCents < 0 ? `You owe ${name} ${money(pair.netCents)}` : 'Equal balances · No payment needed'}</Text>
          <GlassButton disabled={disabled || busy} onPress={() => { setError(null); setReview({ pair: { ...pair, obligations: pair.obligations.map(item => ({ ...item })) }, scope }); }} accessibilityLabel={`Settle up with ${name}`}><Text style={{ ...text, color: colors.actionForeground }}>Settle up with {name}</Text></GlassButton>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Included expenses with ${name}, ${pair.obligations.length}`} accessibilityState={{ expanded: isExpanded }} onPress={() => setExpanded(isExpanded ? null : pair.personId)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}><Feather name={isExpanded ? 'chevron-down' : 'chevron-right'} color={colors.mutedForeground} size={18} /><Text style={muted}>Included expenses · {pair.obligations.length}</Text></TouchableOpacity>
          {isExpanded && pair.obligations.map(item => { const expense = expenses.find(expense => expense.id === item.expenseId); return expense ? <TouchableOpacity key={item.expenseId} accessibilityRole="button" accessibilityLabel={`View ${expense.title}`} onPress={() => onViewExpense(expense)} style={{ paddingVertical: 12, borderTopWidth: 1, borderColor: colors.border, gap: 5 }}><Text style={text}>{expense.title}</Text><Text style={muted}>Paid by {expense.paidBy === pair.personId ? name : 'you'} · {expense.date}</Text><Text style={text}>{item.debtorId === pair.personId ? `${name} owes you` : `You owe ${name}`} {money(item.remainingCents)}</Text></TouchableOpacity> : null; })}
        </View>;
      })}
    </View>}
    <Modal visible={!!selected} transparent animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 16 }}>
        <GlassModalBackdrop onPress={busy ? undefined : close} />
        <GlassModalSurface style={{ padding: 22, borderRadius: 24, maxHeight: '85%', gap: 20 }}>
          <ScrollView contentContainerStyle={{ gap: 18 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}><Text accessibilityRole="header" style={{ ...strong, flex: 1 }}>Settle up with {selectedName}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Close net settlement" disabled={busy} onPress={close} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}><Feather name="x" size={22} color={colors.foreground} /></TouchableOpacity></View>
            <Text style={text}>{selectedName} owes you {money(selected?.owedCents ?? 0)}</Text>
            <Text style={text}>You owe {selectedName} {money(selected?.owingCents ?? 0)}</Text>
            <Text style={strong}>{!selected?.netCents ? 'No payment needed' : selected.netCents > 0 ? `${selectedName} pays you ${money(selected.netCents)}` : `You pay ${selectedName} ${money(selected.netCents)}`}</Text>
            {!!selected && selected.owingCents > 0 && selected.owedCents > 0 && <Text style={muted}>{money(Math.min(selected.owingCents, selected.owedCents))} in each direction cancels out. {selected.netCents === 0 ? 'Confirm to settle both balances.' : 'One net payment settles the rest.'}</Text>}
            {!!selected?.netCents && <Text style={muted}>Record money you’ve already {selected.netCents > 0 ? 'received' : 'paid'}. SweetMate doesn’t transfer money.</Text>}
            {error && <InlineFeedback tone="error" message={error} />}
          </ScrollView>
          <GlassButton disabled={busy || disabled} onPress={() => void record()} accessibilityLabel={!selected?.netCents ? 'Confirm equal balances settled' : `Record ${money(selected.netCents)} ${selected.netCents > 0 ? 'received' : 'paid'}`}><Text style={{ ...text, color: colors.actionForeground }}>{busy ? 'Saving…' : !selected?.netCents ? 'Confirm balances settled' : `Record ${money(selected.netCents)} ${selected.netCents > 0 ? 'received' : 'paid'}`}</Text></GlassButton>
        </GlassModalSurface>
      </View>
    </Modal>
  </>;
}
