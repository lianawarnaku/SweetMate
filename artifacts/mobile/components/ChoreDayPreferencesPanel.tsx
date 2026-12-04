import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppContext } from '@/context/AppContext';
import { useTheme } from '@/constants/colors';
import { GlassButton } from '@/components/GlassButton';
import { CHORE_DAYS, planningWeekStart, addPlanningDays } from '@/lib/choreDayPlanning';
import { householdDateKey } from '@/lib/choreTimezone';
export function ChoreDayPreferencesPanel() {
 const colors=useTheme();
 const {householdId,currentUserId,householdTimezone,choreDayPreferences,choreDayPlanningReady,refreshChoreDayPlanning,saveChoreDays}=useAppContext();
 const latest=choreDayPreferences.filter(p=>p.householdId===householdId&&p.memberId===currentUserId).sort((a,b)=>b.effectiveOn.localeCompare(a.effectiveOn))[0];
 const [preferred,setPreferred]=useState<number[]>([]),[avoid,setAvoid]=useState<number[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const saving=useRef(false),dirty=useRef(false),scope=useRef(`${householdId}:${currentUserId}`);
 useEffect(()=>{scope.current=`${householdId}:${currentUserId}`;dirty.current=false;setMessage('');setPreferred(latest?.preferredDays ?? []);setAvoid(latest?.avoidDays ?? []);},[householdId,currentUserId]);
 useEffect(()=>{if(!dirty.current){setPreferred(latest?.preferredDays ?? []);setAvoid(latest?.avoidDays ?? []);}},[JSON.stringify(latest)]);
 const toggle=(day:number,kind:'preferred'|'avoid')=>{dirty.current=true;setMessage('');if(kind==='preferred'){setPreferred(current=>current.includes(day)?current.filter(d=>d!==day):[...current,day]);setAvoid(current=>current.filter(d=>d!==day));}else{if(!avoid.includes(day)&&avoid.length===6){setMessage('Leave at least one available day.');return;}setAvoid(current=>current.includes(day)?current.filter(d=>d!==day):[...current,day]);setPreferred(current=>current.filter(d=>d!==day));}};
 const starts=addPlanningDays(planningWeekStart(householdDateKey(new Date(),householdTimezone)),7);
 return <View style={[styles.panel,{backgroundColor:colors.card,borderColor:colors.border}]}>
  <Text accessibilityRole="header" style={[styles.title,{color:colors.foreground}]}>Which days work best?</Text>
  <Text style={[styles.body,{color:colors.mutedForeground}]}>Plan your flexible weekly chores on these days when it’s your turn. Leave all unselected for any available day.</Text>
  {(['preferred','avoid'] as const).map(kind=><View key={kind} style={styles.group}>
    {kind==='avoid'&&<><Text accessibilityRole="header" style={[styles.title,{color:colors.foreground}]}>Any days to avoid?</Text><Text style={[styles.body,{color:colors.mutedForeground}]}>Optional · We’ll choose another day where possible.</Text></>}
    <View style={styles.days}>{CHORE_DAYS.map((name,day)=>{const selected=(kind==='preferred'?preferred:avoid).includes(day);return <TouchableOpacity key={name} accessibilityRole="checkbox" aria-checked={selected} accessibilityLabel={`${kind==='preferred'?'Prefer':'Avoid'} ${name}`} accessibilityState={{checked:selected,disabled:busy||!choreDayPlanningReady}} disabled={busy||!choreDayPlanningReady} onPress={()=>toggle(day,kind)} style={[styles.day,{backgroundColor:selected?colors.primary:colors.secondary,borderColor:colors.border}]}><Text style={[styles.dayText,{color:selected?colors.primaryForeground:colors.foreground}]}>{['M','Tu','W','Th','F','Sa','Su'][day]}</Text></TouchableOpacity>;})}</View>
  </View>)}
  <Text style={[styles.body,{color:colors.mutedForeground}]}>Changes start the week of {starts}. Your current week, rotation, and effort split stay the same. Weekly windows run Monday–Sunday in your household’s timezone. Daily, monthly, and fixed manual schedules keep their dates.</Text>
  {!choreDayPlanningReady&&<Text style={[styles.body,{color:colors.mutedForeground}]}>Day preferences are unavailable until your household’s settings finish loading.</Text>}
  {!choreDayPlanningReady&&<GlassButton tone="neutral" onPress={()=>void refreshChoreDayPlanning().catch(error=>setMessage(error instanceof Error?error.message:'Unable to load preferences.'))} accessibilityLabel="Retry loading chore day preferences"><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Retry loading</Text></GlassButton>}
  <GlassButton disabled={busy||!choreDayPlanningReady} accessibilityLabel="Save chore day preferences" onPress={async()=>{if(saving.current)return;const key=scope.current;saving.current=true;setBusy(true);try{await saveChoreDays(preferred,avoid);if(scope.current===key){dirty.current=false;setMessage(`Saved. Applies from ${starts}.`);}}catch(error){if(scope.current===key)setMessage(error instanceof Error?error.message:'Unable to save. Try again.');}finally{saving.current=false;if(scope.current===key)setBusy(false);}}}>{busy?<ActivityIndicator color={colors.actionForeground}/>:<Text style={[styles.buttonText,{color:colors.actionForeground}]}>Save preferred days</Text>}</GlassButton>
  {!!message&&<Text accessibilityLiveRegion="polite" style={[styles.body,{color:colors.foreground}]}>{message}</Text>}
 </View>;
}
const styles=StyleSheet.create({panel:{borderWidth:1,borderRadius:18,padding:16,gap:12},title:{fontFamily:'Inter_600SemiBold',fontSize:15},body:{fontFamily:'Inter_400Regular',fontSize:12,lineHeight:18},group:{gap:10},days:{flexDirection:'row',flexWrap:'wrap',gap:4},day:{minWidth:32,minHeight:44,flexGrow:1,borderRadius:10,borderWidth:StyleSheet.hairlineWidth,alignItems:'center',justifyContent:'center'},dayText:{fontFamily:'Inter_500Medium',fontSize:12},buttonText:{fontFamily:'Inter_600SemiBold',fontSize:14}});
