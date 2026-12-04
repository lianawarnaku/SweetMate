import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import React, { useState, useRef } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/constants/colors';
import { GlassModalSurface, GlassModalBackdrop } from '@/components/GlassModalSurface';
import { GlassButton } from '@/components/GlassButton';
import { useAppContext, type Chore } from '@/context/AppContext';
import { addPlanningDays, CHORE_DAYS } from '@/lib/choreDayPlanning';
import { householdDateKey } from '@/lib/choreTimezone';
export function MoveChoreDaySheet({chore,onClose}:{chore:Chore;onClose:()=>void}){
 const colors=useTheme(),insets=useSafeAreaInsets();const {moveChorePlannedDay,householdTimezone}=useAppContext();const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const saving=useRef(false);const {reduceMotion}=useAccessibilityPreferences();
 const today=householdDateKey(new Date(),householdTimezone);
 return <Modal visible transparent animationType={reduceMotion ? "none" : "fade"} onRequestClose={()=>{if(!busy)onClose();}}><View style={styles.overlay}><GlassModalBackdrop/><GlassModalSurface style={[styles.sheet,{paddingBottom:Math.max(16,insets.bottom)}]}><Text accessibilityRole="header" style={[styles.title,{color:colors.foreground}]}>Move planned day</Text><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>{chore.title}</Text><Text style={{ fontFamily: "Inter_400Regular",color:colors.mutedForeground}}>Choose a remaining day in {chore.weeklyWindowStart}–{chore.weeklyWindowEnd}. This changes only this turn.</Text><ScrollView contentContainerStyle={{gap:8}}>{Array.from({length:7},(_,day)=>addPlanningDays(chore.weeklyWindowStart!,day)).filter(date=>date>=today).map(date=><GlassButton key={date} tone="neutral" disabled={busy} accessibilityLabel={`Move this turn to ${date}`} onPress={async()=>{if(saving.current)return;saving.current=true;setBusy(true);setError('');try{await moveChorePlannedDay(chore.id,date);onClose();}catch(e){setError(e instanceof Error?e.message:'Unable to move this turn.');setBusy(false);}finally{saving.current=false;}}}><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>{CHORE_DAYS[(new Date(`${date}T12:00:00Z`).getUTCDay()+6)%7]} · {date}{date===chore.plannedDate?' · Current plan':''}</Text></GlassButton>)}</ScrollView>{busy&&<ActivityIndicator color={colors.foreground}/>} {!!error&&<Text accessibilityRole="alert" style={{ fontFamily: "Inter_400Regular",color:colors.destructive}}>{error}</Text>}<GlassButton tone="neutral" disabled={busy} onPress={onClose}><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Cancel</Text></GlassButton></GlassModalSurface></View></Modal>;
}
const styles=StyleSheet.create({overlay:{flex:1,justifyContent:'flex-end'},sheet:{padding:20,gap:14,borderTopLeftRadius:24,borderTopRightRadius:24,maxHeight:'85%'},title:{fontFamily:'Inter_700Bold',fontSize:20}});
