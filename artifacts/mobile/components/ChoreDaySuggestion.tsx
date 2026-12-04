import type { Href } from "expo-router";
import React, { useEffect, useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useTheme } from '@/constants/colors';
import { GlassButton } from '@/components/GlassButton';
import { missedChoreDaySuggestion, CHORE_DAYS } from '@/lib/choreDayPlanning';
export function ChoreDaySuggestion(){
 const colors=useTheme();const {chores,currentUserId,householdId,householdTimezone,choreDayPreferences,choreDayPlanningReady,saveChoreDays}=useAppContext();
 const suggestion=missedChoreDaySuggestion(chores,currentUserId,new Date(),householdTimezone);
 const key=suggestion?`sweetmate:chore-day-suggestion:${householdId}:${suggestion.key}`:'';
 const [readyKey,setReadyKey]=useState(''),[hidden,setHidden]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;setReadyKey('');setHidden(false);if(key)void AsyncStorage.getItem(key).then(value=>{if(active){setHidden(value==='dismissed');setReadyKey(key);}}).catch(()=>{});return()=>{active=false;};},[key]);
 if(!suggestion||hidden||readyKey!==key||!choreDayPlanningReady)return null;
 const latest=choreDayPreferences.filter(p=>p.householdId===householdId&&p.memberId===currentUserId).sort((a,b)=>b.effectiveOn.localeCompare(a.effectiveOn))[0];
 const nextDay=[...(latest?.preferredDays??[]),5,6,0,1,2,3,4].find(day=>day!==suggestion.day&&!latest?.avoidDays.includes(day));
 const dismiss=async()=>{await AsyncStorage.setItem(key,'dismissed');setHidden(true);};
 return <View style={[styles.card,{backgroundColor:colors.card,borderColor:colors.border}]}><Text style={[styles.small,{color:colors.mutedForeground}]}>PRIVATE SUGGESTION · ONLY YOU</Text><Text accessibilityRole="header" style={[styles.title,{color:colors.foreground}]}>Try a different day?</Text><Text style={[styles.body,{color:colors.foreground}]}>{suggestion.missed} of your last {suggestion.total} weeks with chores planned for {CHORE_DAYS[suggestion.day]} ended with unfinished or late work.</Text><Text style={[styles.body,{color:colors.mutedForeground}]}>Change future preferred days without changing your rotation. Your current week stays as it is.</Text>{nextDay!==undefined&&<GlassButton disabled={busy} onPress={async()=>{if(busy)return;setBusy(true);try{await saveChoreDays([nextDay],(latest?.avoidDays??[]).filter(day=>day!==nextDay));await dismiss();}catch(e){setError(e instanceof Error?e.message:'Unable to save.');setBusy(false);}}}><Text style={{ fontFamily: "Inter_400Regular",color:colors.actionForeground}}>Use {CHORE_DAYS[nextDay]} from next week</Text></GlassButton>}<GlassButton tone="neutral" disabled={busy} onPress={()=>router.push('/chore-preferences' as Href)}><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Change preferred days</Text></GlassButton><GlassButton tone="neutral" disabled={busy} onPress={()=>void dismiss().catch(()=>setError('Unable to dismiss. Try again.'))}><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Keep my days</Text></GlassButton><Text style={[styles.small,{color:colors.mutedForeground}]}>Just busy this week? Open a chore → Move planned day.</Text>{!!error&&<Text accessibilityRole="alert" style={{ fontFamily: "Inter_400Regular",color:colors.destructive}}>{error}</Text>}</View>;
}
const styles=StyleSheet.create({card:{marginVertical:12,padding:16,borderWidth:1,borderRadius:18,gap:10},title:{fontFamily:'Inter_600SemiBold',fontSize:18},body:{fontFamily:'Inter_400Regular',fontSize:13,lineHeight:20},small:{fontFamily:'Inter_400Regular',fontSize:11,lineHeight:17}});
