import assert from 'node:assert/strict';
import { mySweetWidgetSnapshot, mySweetWidgetTimeline, type MySweetWidgetSource } from './mySweetWidget.ts';
import type { Chore } from '../context/AppContext';
import type { PersonalScheduleItem } from './personalSchedule.ts';

const now = new Date('2026-12-07T17:00:00Z');
const chore: Chore = {id:'chore', title:'Private', assignedTo:'me', householdId:'home', dueDate:'2026-12-07T14:00:00Z', scheduledDate:'2026-12-07', completed:false, points:10, category:'cleaning'};
const item: PersonalScheduleItem = {id:'calendar',user_id:'me',source:'google-event',resource_id:'r',provider_id:'p',title:'Private',starts_at:'2026-12-07T14:00:00Z',ends_at:'2026-12-07T15:00:00Z',starts_on:null,ends_on:null,busy:true,link:null,app_completed_at:null,override_start:null,override_end:null,period_override:null};
const source: MySweetWidgetSource = {chores:[chore],items:[item,{...item,id:'personal',source:'personal-task',app_completed_at:now.toISOString()}],userId:'me',householdId:'home',timezone:'America/New_York',agendaTimezone:'America/New_York',calendarEnabled:true,ready:true};
const count = (s: MySweetWidgetSource, date=now) => {const result=mySweetWidgetSnapshot(s,date);return [result.completed,result.total];};
assert.deepEqual(count(source),[1,3], 'calendar elapsed time is not a checkmark; personal completion counts');
assert.deepEqual(count({...source,chores:[chore,{...chore,assignedTo:'other',id:'other'},{...chore,householdId:'other',id:'other-home'},chore],items:[...source.items,{...item,user_id:'other',id:'other'}]}),[1,3], 'ownership, household and duplicate IDs are isolated');
assert.deepEqual(count({...source,calendarEnabled:false}),[1,2], 'personal tasks remain when Calendar is off');
assert.deepEqual(count({...source,chores:[{...chore,completed:true,completedAt:now.toISOString()}]}),[2,3]);
assert.deepEqual(count({...source,chores:[{...chore,completed:false,completedAt:now.toISOString()}]}),[1,3], 'undo immediately reduces numerator');
assert.deepEqual(count({...source,ready:false}),[0,0], 'loading/sign-out clears all previous counts');
assert.deepEqual(count({...source,chores:[{...chore,dueDate:'2026-11-01T14:00:00Z',scheduledDate:'2026-11-01'},{...chore,id:'skip',skippedAt:now.toISOString()}],items:[]}),[0,0], 'archived and skipped chores are excluded');
assert.deepEqual(count({...source,chores:[{...chore,completed:true,completedAt:'2026-12-06T17:00:00Z'}],items:[]}),[0,0], 'completion retention expires at exactly 24 hours');
assert.deepEqual(count({...source,chores:[],items:[{...item,source:'personal-task',starts_at:null,ends_at:null,starts_on:null}]}),[0,1], 'undated personal tasks remain actionable');
const timeline = mySweetWidgetTimeline(source,now);
assert(timeline.some(e=>e.date.toISOString()==='2026-12-08T05:00:00.000Z'), 'local midnight has a timeline entry');
assert.deepEqual(count(source,new Date('2026-12-08T05:00:00Z')),[0,2], 'new day retains incomplete calendar obligations; prior-day completions remain in Completed');
assert.equal(timeline.at(-1)?.props.ready,false,'expired cached timeline asks to reopen the app');
assert(!JSON.stringify(timeline).includes('Private'),'shared payload contains no item titles');
console.log('My Sweet widget ownership, calendar/personal completion, undo, retention and timeline checks passed.');

assert.deepEqual(count({...source,calendarEnabled:false,items:[{...item,source:"apple-event",app_completed_at:now.toISOString()}]}),[1,2], "Apple events count without Google enabled");

assert(timeline.some(entry => entry.date.toISOString() === '2026-12-08T17:00:00.000Z'), 'widget refreshes at exact personal completion expiry');
assert.deepEqual(count({...source,chores:[],items:[item]},new Date('2026-12-14T15:00:00Z')),[0,0], 'widget removes calendar imports exactly seven days after event end');
