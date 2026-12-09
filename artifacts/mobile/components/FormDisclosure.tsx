import React, { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '@/constants/colors';
/** Optional choices stay one quiet summary row until needed. Values live in the parent form. */
export function FormDisclosure({title,summary,children,defaultOpen=false}:{title:string;summary?:string;children:ReactNode;defaultOpen?:boolean}) {
 const colors=useTheme(),[open,setOpen]=useState(defaultOpen);
 return <View style={[styles.section,{borderBottomColor:colors.border}]}><Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{expanded:open}} onPress={()=>setOpen(v=>!v)} style={styles.row}><Text style={[styles.title,{color:colors.primary}]}>{title}</Text>{summary?<Text numberOfLines={2} style={[styles.summary,{color:colors.mutedForeground}]}>{summary}</Text>:null}<Feather name={open?'chevron-up':'chevron-down'} size={17} color={colors.primary}/></Pressable>{open?<View style={styles.content}>{children}</View>:null}</View>;
}
const styles=StyleSheet.create({section:{borderBottomWidth:StyleSheet.hairlineWidth},row:{minHeight:54,flexDirection:'row',alignItems:'center',gap:10,paddingVertical:8},title:{fontFamily:'Inter_500Medium',fontSize:14,flexShrink:1},summary:{fontFamily:'Inter_400Regular',fontSize:13,flex:1,textAlign:'right'},content:{gap:12,paddingBottom:16}});
