import React,{useEffect,useRef} from 'react';
import {FlatList,Platform,StyleSheet,Text,TouchableOpacity,View} from 'react-native';
import {useTheme} from '@/constants/colors';
import {clockToWheel,wheelToClock} from '@/lib/timeWheel';
const ROW=44;
function Wheel({label,values,index,onChange,disabled}:{label:string;values:string[];index:number;onChange:(index:number)=>void;disabled:boolean}){
 const colors=useTheme(),list=useRef<FlatList<string>>(null);
 useEffect(()=>{list.current?.scrollToOffset({offset:index*ROW,animated:false});},[index]);
 const change=(next:number)=>{if(!disabled)onChange(Math.max(0,Math.min(values.length-1,next)));};
 const end=(offset:number)=>change(Math.round(offset/ROW));
 const keyboard=Platform.OS==='web'?{onKeyDown:(event:{nativeEvent:{key?:string};preventDefault:()=>void})=>{if(event.nativeEvent.key==='ArrowUp'||event.nativeEvent.key==='ArrowDown'){event.preventDefault();change(index+(event.nativeEvent.key==='ArrowUp'?-1:1));}}}:{};
 return <View style={styles.column}><Text style={[styles.label,{color:colors.mutedForeground}]}>{label}</Text><View accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{min:0,max:values.length-1,now:index,text:values[index]}} accessibilityActions={[{name:'increment'},{name:'decrement'}]} accessibilityState={{disabled}} onAccessibilityAction={event=>change(index+(event.nativeEvent.actionName==='increment'?1:-1))} focusable {...keyboard} style={styles.wheel}>
 <FlatList ref={list} data={values} keyExtractor={value=>value} scrollEnabled={!disabled} showsVerticalScrollIndicator={false} snapToInterval={ROW} decelerationRate="fast" bounces={false} contentContainerStyle={{paddingVertical:ROW*2}} getItemLayout={(_,i)=>({length:ROW,offset:i*ROW,index:i})} initialScrollIndex={index} onMomentumScrollEnd={event=>end(event.nativeEvent.contentOffset.y)} onScrollEndDrag={event=>{if(!event.nativeEvent.velocity?.y)end(event.nativeEvent.contentOffset.y);}} renderItem={({item,index:row})=><TouchableOpacity disabled={disabled} accessible={false} onPress={()=>change(row)} style={styles.item}><Text style={[styles.value,{color:row===index?colors.foreground:colors.mutedForeground,opacity:row===index?1:Math.abs(row-index)>1?.4:.7,fontFamily:row===index?'Inter_600SemiBold':'Inter_400Regular'}]}>{item}</Text></TouchableOpacity>}/>
 </View></View>;
}
export function TaskTimeWheel({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const colors=useTheme(),selection=clockToWheel(value);
 return <View style={[styles.picker,{backgroundColor:colors.card,borderColor:colors.border}]}><View pointerEvents="none" style={[styles.rail,{backgroundColor:colors.secondary}]}/><View style={styles.columns}>
 <Wheel label="Hour" values={Array.from({length:12},(_,i)=>String(i+1))} index={selection.hour} disabled={disabled} onChange={hour=>onChange(wheelToClock(hour,selection.minute,selection.period))}/>
 <Wheel label="Minute" values={Array.from({length:60},(_,i)=>String(i).padStart(2,'0'))} index={selection.minute} disabled={disabled} onChange={minute=>onChange(wheelToClock(selection.hour,minute,selection.period))}/>
 <Wheel label="AM / PM" values={['AM','PM']} index={selection.period} disabled={disabled} onChange={period=>onChange(wheelToClock(selection.hour,selection.minute,period))}/>
 </View></View>;
}
const styles=StyleSheet.create({picker:{borderWidth:1,borderRadius:16,padding:10,overflow:'hidden'},columns:{flexDirection:'row',gap:4},column:{flex:1,minWidth:0},label:{fontFamily:'Inter_500Medium',fontSize:11,lineHeight:20,textAlign:'center'},wheel:{height:ROW*5},item:{height:ROW,justifyContent:'center',alignItems:'center'},value:{fontSize:23,fontVariant:['tabular-nums']},rail:{position:'absolute',left:8,right:8,top:10+20+ROW*2,height:ROW,borderRadius:9}});
