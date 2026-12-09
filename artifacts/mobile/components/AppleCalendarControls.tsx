import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { GlassButton } from '@/components/GlassButton';
import { GlassModalSurface, GlassModalBackdrop } from '@/components/GlassModalSurface';
import { useTheme } from '@/constants/colors';
import { useAccessibilityPreferences } from '@/hooks/useAccessibilityPreferences';
import type { useAppleCalendar } from '@/hooks/useAppleCalendar';

type Connection = ReturnType<typeof useAppleCalendar>;
export function AppleCalendarControls({ connection, googleConnected = false, placement = 'settings', link = false }: { connection: Connection; googleConnected?: boolean; placement?: 'home' | 'settings'; link?: boolean }) {
  const colors = useTheme(), insets = useSafeAreaInsets(), { reduceMotion } = useAccessibilityPreferences();
  const [visible,setVisible] = useState(false), [selected,setSelected] = useState<string[]>([]), [error,setError] = useState<string | null>(null), [busy,setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const open = async () => {
    setSelected(connection.calendarIds); setError(null); setVisible(true); setBusy(true);
    try { await connection.connect(); } catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'Apple calendars could not load.'); }
    finally { if (mounted.current) setBusy(false); }
  };
  const save = async () => {
    setBusy(true); setError(null);
    try { await connection.configure(selected); if (mounted.current) setVisible(false); }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'Apple Calendar could not be saved.'); }
    finally { if (mounted.current) setBusy(false); }
  };
  const stop = async () => {
    setBusy(true); setError(null);
    try { await connection.disconnect(); if (mounted.current) setVisible(false); }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'The setting could not be saved.'); }
    finally { if (mounted.current) setBusy(false); }
  };
  const close = () => { if (!busy) setVisible(false); };
  const status = !connection.supported ? 'Available in the iPhone and iPad app.' : !connection.ready ? 'Checking Apple Calendar…' : connection.enabled ? `${connection.calendarIds.length} calendar${connection.calendarIds.length === 1 ? '' : 's'} imported · This device` : 'Import events from calendars on this device.';
  return <View style={[styles.controls, !link && placement === 'home' && styles.home]}>
    {link ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Or Apple Calendar" accessibilityHint={connection.supported ? 'Choose calendars to import into My Sweet' : 'Available in the iPhone and iPad app'} disabled={!connection.supported || !connection.ready || busy} onPress={() => void open()} style={{minHeight:44,justifyContent:'center',flexShrink:1}}><Text style={{fontFamily:'Inter_400Regular',fontSize:12,textDecorationLine:'underline',color:colors.primary}}>Or Apple Calendar</Text></TouchableOpacity> : <GlassButton tone="neutral" accessibilityLabel={connection.enabled ? 'Manage Apple Calendar imports' : 'Connect Apple Calendar'} disabled={!connection.supported || !connection.ready || busy} onPress={() => void open()}>
      <Feather name="calendar" size={16} color={colors.primary} /><Text style={[styles.name, {color:colors.foreground}]}>{connection.enabled ? 'Apple Calendar imports' : 'Connect Apple Calendar'}</Text>
    </GlassButton>}
    {!link && (placement === 'settings' || !connection.supported) && <Text style={[styles.meta,{color:colors.mutedForeground}]}>{status}</Text>}
    {!link && connection.enabled && placement === 'settings' && <GlassButton tone="neutral" disabled={busy || connection.busy} accessibilityLabel="Refresh Apple Calendar imports" onPress={() => void connection.refresh()}><Text style={[styles.name,{color:colors.primary}]}>{connection.busy ? 'Refreshing…' : 'Refresh Apple events'}</Text></GlassButton>}
    {connection.error && <Text accessibilityRole="alert" style={[styles.meta,{color:colors.destructive}]}>{connection.error}</Text>}
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={close}>
      <View style={[styles.overlay,{paddingTop:insets.top+16,paddingBottom:insets.bottom+16}]}>
        <GlassModalBackdrop onPress={close} accessibilityLabel="Close Apple Calendar setup" />
        <GlassModalSurface style={styles.sheet}>
          <Text accessibilityRole="header" style={[styles.title,{color:colors.foreground}]}>Apple Calendar</Text>
          <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:14}} keyboardShouldPersistTaps="handled">
            <Text style={[styles.meta,{color:colors.mutedForeground}]}>Import only. Events appear in My Sweet. Checking an event completes it in SweetMate without changing Apple Calendar.</Text>
            <Text style={[styles.meta,{color:colors.mutedForeground}]}>Imports and checkmarks stay on this device, for this account and household.</Text>
            {googleConnected && <Text style={[styles.meta,{color:colors.warning}]}>Avoid selecting a calendar you already import through Google. Importing it through both connections can show duplicate events.</Text>}
            {busy && <ActivityIndicator color={colors.primary} />}
            {connection.granted && !busy && connection.calendars.length === 0 && <Text style={[styles.meta,{color:colors.mutedForeground}]}>No event calendars found. Add a calendar in Apple Calendar, then reopen this setup.</Text>}
            {connection.granted && connection.calendars.map(calendar => <GlassButton key={calendar.id} tone="neutral" accessibilityRole="checkbox" accessibilityLabel={`${calendar.title}, ${calendar.account}`} accessibilityState={{checked:selected.includes(calendar.id)}} disabled={busy} style={styles.choice} onPress={() => setSelected(ids => ids.includes(calendar.id) ? ids.filter(id => id !== calendar.id) : [...ids,calendar.id])}>
              <Feather name={selected.includes(calendar.id)?'check-square':'square'} size={19} color={colors.primary} /><View style={{flex:1}}><Text style={[styles.name,{color:colors.foreground}]}>{calendar.title}</Text><Text style={[styles.meta,{color:colors.mutedForeground}]}>{calendar.account}</Text></View>
            </GlassButton>)}
            {!connection.granted && !busy && <GlassButton tone="neutral" onPress={() => void Linking.openSettings().catch(() => setError('Open iPhone Settings, then SweetMate, to allow calendar access.'))}><Text style={[styles.name,{color:colors.primary}]}>Open iPhone Settings</Text></GlassButton>}
            {(error || connection.error) && <Text accessibilityRole="alert" style={[styles.meta,{color:colors.destructive}]}>{error || connection.error}</Text>}
            {link && connection.enabled && <GlassButton tone="neutral" disabled={busy || connection.busy} onPress={() => void connection.refresh()}><Text style={[styles.name,{color:colors.primary}]}>Refresh Apple events</Text></GlassButton>}
            {connection.enabled && <GlassButton tone="neutral" disabled={busy} onPress={() => void stop()}><Text style={[styles.name,{color:colors.primary}]}>Stop importing Apple Calendar</Text></GlassButton>}
          </ScrollView>
          <View style={styles.actions}>
            <GlassButton tone="neutral" disabled={busy} onPress={close} style={styles.button}><Text style={[styles.name,{color:colors.foreground}]}>Cancel</Text></GlassButton>
            <GlassButton disabled={busy || !connection.granted || !selected.length} onPress={() => void save()} style={styles.button}><Text style={[styles.name,{color:colors.actionForeground}]}>Import calendars</Text></GlassButton>
          </View>
        </GlassModalSurface>
      </View>
    </Modal>
  </View>;
}
const styles=StyleSheet.create({controls:{gap:8},home:{marginHorizontal:16,marginVertical:8},name:{fontFamily:'Inter_500Medium',fontSize:14,flexShrink:1},meta:{fontFamily:'Inter_400Regular',fontSize:13,lineHeight:19},overlay:{flex:1,paddingHorizontal:16,justifyContent:'center'},sheet:{width:'100%',maxWidth:520,maxHeight:'100%',alignSelf:'center',borderRadius:24,padding:20,gap:18},title:{fontFamily:'Inter_700Bold',fontSize:21},choice:{justifyContent:'flex-start',minHeight:54},actions:{flexDirection:'row',gap:10},button:{flex:1,borderRadius:12}});
