import type { PersonalScheduleItem } from './personalSchedule.ts';
export interface PrivatePersonalTask { id:string;user_id:string;title:string;task_date:string|null;task_time:string|null;timezone:string;starts_at:string|null;completed_at:string|null;revision:number }
export interface PersonalTaskDraft { id:string;title:string;date:string|null;time:string|null;timezone:string;revision?:number }
export function validatePersonalTask(draft:PersonalTaskDraft){
 if(!draft.title.trim()||draft.title.trim().length>160)throw new Error('Enter a task name up to 160 characters.');
 if(draft.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)||new Date(`${draft.date}T12:00:00Z`).toISOString().slice(0,10)!==draft.date))throw new Error('Choose a valid date.');
 if(draft.time&&(!draft.date||!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time)))throw new Error('Choose a date and valid time, or turn time off.');
 try{new Intl.DateTimeFormat('en-US',{timeZone:draft.timezone}).format();}catch{throw new Error('Choose a valid timezone.');}
}
export function personalTaskScheduleItem(task:PrivatePersonalTask):PersonalScheduleItem {
 return {id:`personal:${task.id}`,user_id:task.user_id,source:'personal-task',resource_id:'sweetmate-private',provider_id:task.id,title:task.title,starts_at:task.starts_at,ends_at:null,starts_on:task.task_date,ends_on:null,busy:false,link:null,app_completed_at:task.completed_at,override_start:null,override_end:null,period_override:null};
}
export function compareScheduleItems(a:PersonalScheduleItem,b:PersonalScheduleItem){const at=a.override_start??a.starts_at,bt=b.override_start??b.starts_at;return at&&bt?Date.parse(at)-Date.parse(bt)||a.title.localeCompare(b.title):at?-1:bt?1:a.title.localeCompare(b.title);}
