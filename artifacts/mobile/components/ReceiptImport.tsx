import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Platform,StyleSheet,Text,View} from 'react-native';
import {Feather} from '@expo/vector-icons';
import {GlassButton} from '@/components/GlassButton';
import {CalendarDateField} from '@/components/CalendarDateField';
import {useTheme} from '@/constants/colors';
import {TextInput} from 'react-native';
import {captureReceipt,recognizeReceipt,discardReceipt,receiptScannerAvailable} from '@/lib/receiptScanner';
import {parseReceipt,validateReceiptReview,type ReceiptReview,type ReceiptSuggestion} from '@/lib/receipt';
import {expenseDateInputValue} from '@/lib/expenseDate';

type ReviewState={uri:string;suggestion:ReceiptSuggestion;draft:ReceiptReview};
export function ReceiptImport({visible,disabled,scope,onReviewChange,onApply}:{visible:boolean;disabled:boolean;scope:string;onReviewChange:(value:boolean)=>void;onApply:(review:ReceiptReview)=>void}){
 const colors=useTheme(),[review,setReview]=useState<ReviewState|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
 const current=useRef(scope);current.current=scope;const sequence=useRef(0),image=useRef<string|null>(null),mounted=useRef(true),running=useRef(false);
 const changeRef=useRef(onReviewChange);changeRef.current=onReviewChange;
 const reset=()=>{++sequence.current;running.current=false;discardReceipt(image.current);image.current=null;setReview(null);setBusy(false);setError(null);changeRef.current(false);};
 useEffect(()=>{if(!visible)reset();},[visible]);
 useEffect(()=>{mounted.current=true;reset();return()=>{mounted.current=false;++sequence.current;discardReceipt(image.current);image.current=null;changeRef.current(false);};},[scope]);
 const scan=async(source:'scan'|'photo')=>{
  if(running.current||disabled)return;
  running.current=true;const request=++sequence.current,owner=current.current;setBusy(true);setError(null);changeRef.current(true);
  let uri:string|null=null;
  const active=()=>mounted.current&&current.current===owner&&request===sequence.current;
  try{
   uri=await captureReceipt(source);if(!active()){discardReceipt(uri);return;}
   if(!uri){changeRef.current(false);return;}
   image.current=uri;
   const result=await recognizeReceipt(uri);if(!active()){discardReceipt(uri);return;}
   const suggestion=parseReceipt(result.lines);
   setReview({uri,suggestion,draft:{merchant:suggestion.merchant,date:suggestion.date??expenseDateInputValue(),total:suggestion.total,notes:suggestion.notes}});
  }catch(failure){discardReceipt(uri);if(active()){image.current=null;setError(failure instanceof Error?failure.message:'The receipt could not be read. Try a clearer photo or enter the details manually.');changeRef.current(false);}}
  finally{if(active()){running.current=false;setBusy(false);}}
 };
 if(!visible)return null;
 const available=receiptScannerAvailable();
 if(review){const validation=validateReceiptReview(review.draft);return <View style={[styles.card,{backgroundColor:colors.secondary}]}>
  <Text accessibilityRole="header" style={[styles.title,{color:colors.foreground}]}>Review receipt</Text>
  <Text style={[styles.meta,{color:colors.mutedForeground}]}>Check these suggestions before using them. Nothing has been saved.</Text>
  <Image source={{uri:review.uri}} style={styles.image} resizeMode="contain" accessibilityLabel="Scanned receipt preview" />
  {review.suggestion.warnings.map(warning=><Text key={warning} style={[styles.meta,{color:colors.warning}]}>{warning}</Text>)}
  <Text style={[styles.meta,{color:colors.mutedForeground}]}>Merchant / description</Text>
  <TextInput accessibilityLabel="Receipt merchant" value={review.draft.merchant} onChangeText={merchant=>setReview({...review,draft:{...review.draft,merchant}})} style={[styles.input,{color:colors.foreground,backgroundColor:colors.background}]} />
  <Text style={[styles.meta,{color:colors.mutedForeground}]}>Total in dollars</Text>
  <TextInput accessibilityLabel="Receipt total" value={review.draft.total} keyboardType="decimal-pad" onChangeText={total=>setReview({...review,draft:{...review.draft,total}})} style={[styles.input,{color:colors.foreground,backgroundColor:colors.background}]} />
  <CalendarDateField accessibilityLabel="Receipt date" value={review.draft.date} onChange={date=>{if(date)setReview({...review,draft:{...review.draft,date}});}} />
  <Text style={[styles.meta,{color:colors.mutedForeground}]}>Notes to add · Receipt subtotals</Text>
  <TextInput accessibilityLabel="Receipt notes" multiline value={review.draft.notes??''} placeholder="No subtotal found · Add a note if needed" placeholderTextColor={colors.mutedForeground} onChangeText={notes=>setReview({...review,draft:{...review.draft,notes}})} style={[styles.input,{minHeight:80,color:colors.foreground,backgroundColor:colors.background,textAlignVertical:'top'}]} />
  <Text style={[styles.meta,{color:colors.mutedForeground}]}>The image and recognized text stay on your phone. Only the fields you confirm go into the IOU.</Text>
  {validation&&<Text style={[styles.meta,{color:colors.mutedForeground}]}>{validation}</Text>}
  <GlassButton disabled={Boolean(validation)||disabled} accessibilityLabel="Use receipt details" onPress={()=>{if(validateReceiptReview(review.draft))return;onApply({...review.draft,merchant:review.draft.merchant.trim()});reset();}}><Text style={[styles.name,{color:colors.actionForeground}]}>Use receipt details</Text></GlassButton>
  <GlassButton tone="neutral" onPress={reset}><Text style={[styles.name,{color:colors.foreground}]}>Cancel receipt</Text></GlassButton>
 </View>;}
 return <View style={{gap:10}}>
  {busy?<><ActivityIndicator color={colors.primary}/><Text accessibilityLiveRegion="polite" style={[styles.meta,{color:colors.mutedForeground}]}>Reading receipt on your phone…</Text><GlassButton tone="neutral" onPress={reset}><Text style={[styles.name,{color:colors.foreground}]}>Cancel receipt</Text></GlassButton></>:<>
  <View style={styles.actions}><GlassButton tone="neutral" disabled={disabled||!available} accessibilityLabel="Scan receipt" style={{flex:1}} onPress={()=>void scan('scan')}><Feather name="camera" size={17} color={colors.primary}/><Text style={[styles.name,{color:colors.primary}]}>Scan receipt</Text></GlassButton><GlassButton tone="neutral" disabled={disabled||!available} accessibilityLabel="Choose receipt photo" style={{flex:1}} onPress={()=>void scan('photo')}><Text style={[styles.name,{color:colors.foreground}]}>Choose photo</Text></GlassButton></View>
  <Text style={[styles.meta,{color:colors.mutedForeground}]}>{!available?'Available in an updated iPhone or Android app build.':'Optional · Recognized on this device. Review before saving.'}</Text>
  </>}
  {Platform.OS==='android'&&available&&<Text style={[styles.meta,{color:colors.mutedForeground}]}>Android scanning uses Google ML Kit, which may collect technical diagnostics. Receipt images and text are recognized on your device.</Text>}
  {error&&<Text accessibilityRole="alert" style={[styles.meta,{color:colors.destructive}]}>{error}</Text>}
 </View>;
}
const styles=StyleSheet.create({card:{padding:16,borderRadius:20,gap:12},title:{fontFamily:'Inter_600SemiBold',fontSize:18},meta:{fontFamily:'Inter_400Regular',fontSize:13,lineHeight:19},name:{fontFamily:'Inter_500Medium',fontSize:14,flexShrink:1},actions:{flexDirection:'row',gap:8},input:{minHeight:48,borderRadius:12,padding:12,fontFamily:'Inter_400Regular',fontSize:16},image:{width:'100%',height:180}});
