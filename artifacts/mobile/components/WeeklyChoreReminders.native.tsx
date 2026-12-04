import { useEffect } from 'react';
import { Platform, AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useAppContextSelector } from '@/context/AppContext';
import { useNotificationPreferences } from '@/lib/notificationPreferences';
import { weeklyChoreReminders } from '@/lib/weeklyChoreReminders';
import { reportRuntimeError } from '@/lib/runtimeDiagnostics';
// Serialize replacement/cancellation, including account/household switches.
let queue=Promise.resolve();
export function WeeklyChoreReminders(){
 const {chores,roommates,householdId,currentUserId,householdTimezone,choreDayPreferences,choreDayOverrides,choreDayPlanningReady}=useAppContextSelector(c=>({chores:c.chores,roommates:c.roommates,householdId:c.householdId,currentUserId:c.currentUserId,householdTimezone:c.householdTimezone,choreDayPreferences:c.choreDayPreferences,choreDayOverrides:c.choreDayOverrides,choreDayPlanningReady:c.choreDayPlanningReady}));
 const notification=useNotificationPreferences();
 useEffect(()=>()=>{
  if(Platform.OS!=='ios'||!currentUserId)return;
  const prefix=`weekly-plan:${currentUserId}:${householdId}:`;
  queue=queue.catch(()=>{}).then(async()=>{for(const scheduled of await Notifications.getAllScheduledNotificationsAsync())if(scheduled.identifier.startsWith(prefix))await Notifications.cancelScheduledNotificationAsync(scheduled.identifier);}).catch(error=>reportRuntimeError('clear previous chore reminders',error));
 },[currentUserId,householdId]);
 useEffect(()=>{
  if(Platform.OS!=='ios')return;
  let active=true;
  const sync=()=>{queue=queue.catch(()=>{}).then(async()=>{
   if(!active)return;
   const existing=await Notifications.getAllScheduledNotificationsAsync();
   const own=existing.filter(n=>n.identifier.startsWith('weekly-plan:'));
   const permission=await Notifications.getPermissionsAsync();
   const allowed=householdId&&currentUserId&&choreDayPlanningReady&&notification.userId===currentUserId&&notification.ready&&notification.preferences.chores&&(permission.granted||permission.ios?.status===Notifications.IosAuthorizationStatus.PROVISIONAL);
   const wanted=allowed?weeklyChoreReminders({chores,memberIds:roommates.map(m=>m.id),memberId:currentUserId,householdId:householdId!,timezone:householdTimezone,preferences:choreDayPreferences,overrides:choreDayOverrides,now:new Date()}):[];
   // Respect iOS's pending-notification budget alongside other app alerts.
   const budget=Math.max(0,60-(existing.length-own.length));
   const limited=wanted.slice(0,budget);
   for(const old of own){const next=limited.find(n=>n.id===old.identifier);if(!next||(old.content.data?.plannedAt!==next.at||old.content.title!==next.title||old.content.body!==next.body))await Notifications.cancelScheduledNotificationAsync(old.identifier);}
   for(const next of limited){if(!active)return;if(own.some(n=>n.identifier===next.id&&n.content.data?.plannedAt===next.at&&n.content.title===next.title&&n.content.body===next.body))continue;await Notifications.scheduleNotificationAsync({identifier:next.id,content:{title:next.title,body:next.body,data:{type:'weekly-chore-plan',householdId:next.householdId,memberId:currentUserId,plannedAt:next.at}},trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:new Date(next.at)}});}
  }).catch(error=>reportRuntimeError('schedule planned chore reminders',error));};
  sync();const app=AppState.addEventListener('change',state=>{if(state==='active')sync();});
  const response=Notifications.addNotificationResponseReceivedListener(event=>{const data=event.notification.request.content.data;if(data?.type==='weekly-chore-plan'&&data.memberId===currentUserId&&data.householdId===householdId)router.push('/');});
  return()=>{active=false;app.remove();response.remove();};
 },[chores,roommates,householdId,currentUserId,householdTimezone,choreDayPreferences,choreDayOverrides,choreDayPlanningReady,notification.userId,notification.ready,notification.preferences.chores]);
 return null;
}
