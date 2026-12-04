import { useCallback,useEffect,useRef,useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/pagination';
import { personalTaskScheduleItem,validatePersonalTask,type PrivatePersonalTask,type PersonalTaskDraft } from '@/lib/privatePersonalTasks';
export function usePrivatePersonalTasks(userId:string|null){
 const [state,setState]=useState<{userId:string;rows:PrivatePersonalTask[]}|null>(null),[error,setError]=useState<string|null>(null);
 const current=useRef(userId);current.current=userId;const version=useRef(0),rowsRef=useRef(state);rowsRef.current=state;
 const chains=useRef(new Map<string,Promise<unknown>>());
 const refresh=useCallback(async()=>{if(!userId)return;const request=++version.current;const result=await fetchAllRows<PrivatePersonalTask>(()=>supabase.from('private_personal_tasks').select('*').eq('user_id',userId),[{column:'id'}],{isCurrent:()=>current.current===userId&&request===version.current});if(current.current!==userId||request!==version.current)return;if(result.error){setError('Your personal tasks could not load. Try again.');throw result.error;}setState({userId,rows:result.data??[]});setError(null);},[userId]);
 useEffect(()=>{let active=true;version.current++;setState(null);setError(null);if(!userId)return;const reload=()=>{if(active)void refresh().catch(()=>{});};reload();const channel=supabase.channel(`private-tasks:${userId}`).on('postgres_changes',{event:'*',schema:'public',table:'private_personal_tasks',filter:`user_id=eq.${userId}`},reload).subscribe();const app=AppState.addEventListener('change',status=>{if(status==='active')reload();});return()=>{active=false;version.current++;app.remove();void supabase.removeChannel(channel);};},[userId,refresh]);
 const mutate=useCallback(async(command:'create'|'update'|'delete',id:string,details:Record<string,unknown>)=>{
  if(!userId||current.current!==userId)throw new Error('Sign in to manage your personal tasks.');
  const run=async()=>{
   if(current.current!==userId)throw new Error('The signed-in account changed. Reopen personal tasks.');
   const latest=rowsRef.current?.userId===userId?rowsRef.current.rows.find(row=>row.id===id):undefined;
   if(command!=='create'&&!latest)throw new Error('This personal task is unavailable. Refresh and try again.');
   const {data,error}=await supabase.rpc('mutate_private_personal_task',{task_id:id,command,details:{...details,...(command==='create'?{}:{revision:details.revision??latest!.revision})}});
   if(error){if(current.current===userId)void refresh().catch(()=>{});throw error;}
   if(current.current!==userId)return;
   ++version.current;
   const rows=rowsRef.current?.userId===userId?rowsRef.current.rows:[];
   const next={userId,rows:command==='delete'?rows.filter(row=>row.id!==id):[...rows.filter(row=>row.id!==id),data as PrivatePersonalTask]};
   rowsRef.current=next;setState(next);
  };
  const next=(chains.current.get(id)??Promise.resolve()).catch(()=>{}).then(run);chains.current.set(id,next);try{await next;}finally{if(chains.current.get(id)===next)chains.current.delete(id);}
 },[userId,refresh]);
 const save=useCallback(async(draft:PersonalTaskDraft)=>{validatePersonalTask(draft);await mutate(draft.revision===undefined?'create':'update',draft.id,{title:draft.title.trim(),date:draft.date,time:draft.time,timezone:draft.timezone,...(draft.revision===undefined?{}:{revision:draft.revision})});},[mutate]);
 const rows=state?.userId===userId?state.rows:[];
 return {rows,items:rows.map(personalTaskScheduleItem),ready:state?.userId===userId,error,refresh,save,complete:(id:string,completed:boolean)=>mutate('update',id.replace(/^personal:/,''),{completed}),remove:(draft:PersonalTaskDraft)=>mutate('delete',draft.id,{revision:draft.revision})};
}
