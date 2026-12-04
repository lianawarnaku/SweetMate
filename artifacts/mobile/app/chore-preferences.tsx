import React from 'react';
import { ScrollView, Text, View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/constants/colors';
import { useAppContext } from '@/context/AppContext';
import { GlassButton } from '@/components/GlassButton';
import { ChoreDayPreferencesPanel } from '@/components/ChoreDayPreferencesPanel';
export default function ChorePreferences(){const colors=useTheme(),insets=useSafeAreaInsets();const {householdId,currentUserId}=useAppContext();return <View style={{flex:1,backgroundColor:colors.background,paddingTop:insets.top}}><View style={styles.header}><Text accessibilityRole="header" style={[styles.title,{color:colors.foreground}]}>Chore preferences</Text><GlassButton tone="neutral" onPress={()=>router.back()} accessibilityLabel="Close chore preferences"><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Done</Text></GlassButton></View><ScrollView contentContainerStyle={{padding:16,paddingBottom:insets.bottom+24,gap:16}}><ChoreDayPreferencesPanel key={`${householdId}:${currentUserId}`}/><GlassButton tone="neutral" onPress={()=>router.push('/planning')} accessibilityLabel="Review morning night and assignment preferences"><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Morning, night & assignment preferences</Text></GlassButton></ScrollView></View>;}
const styles=StyleSheet.create({header:{padding:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},title:{fontFamily:'Inter_700Bold',fontSize:22,flex:1}});
