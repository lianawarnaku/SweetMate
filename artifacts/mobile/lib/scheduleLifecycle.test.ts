import assert from 'node:assert/strict';
import type { PersonalScheduleItem } from './personalSchedule.ts';
import { scheduleArchiveBoundary, scheduleDueAt, scheduleItemsForView, visibleScheduleItems } from './scheduleLifecycle.ts';
const now = new Date('2026-12-09T17:00:00Z');
const base: PersonalScheduleItem = {id:'test',user_id:'me',source:'personal-task',resource_id:'personal',provider_id:'test',title:'Task',starts_at:null,ends_at:null,starts_on:'2026-12-02',ends_on:null,busy:false,link:null,app_completed_at:null,override_start:null,override_end:null,period_override:null};
for (const source of ['personal-task','google-task','google-event','apple-event'] as const) {
  const item = {...base,source,starts_at:'2026-12-02T15:00:00Z',ends_at:'2026-12-02T17:00:00Z'};
  assert.equal(scheduleArchiveBoundary(item,'UTC')?.toISOString(),now.toISOString());
  assert.equal(scheduleItemsForView([item],'2026-12-09','UTC',new Date(+now-1),'today').length,1);
  assert.equal(scheduleItemsForView([item],'2026-12-09','UTC',now,'today').length,0);
  assert.equal(scheduleItemsForView([item],'2026-12-09','UTC',now,'archived').length,1);
  const completed = {...item, app_completed_at:'2026-12-08T17:00:00Z'};
  assert.equal(visibleScheduleItems([completed],new Date(+now-1),'UTC').length,1);
  assert.equal(visibleScheduleItems([completed],now,'UTC').length,0);
  assert.equal(scheduleItemsForView([completed],'2026-12-09','UTC',now,'archived').length,0);
  assert.equal(item.app_completed_at,null,'selection never changes saved records');
}
assert.equal(scheduleDueAt(base,'UTC')?.toISOString(),'2026-12-02T23:59:00.000Z');
assert.equal(scheduleDueAt({...base,source:'apple-event',ends_on:'2026-12-04'},'UTC')?.toISOString(),'2026-12-03T23:59:00.000Z');
assert.equal(scheduleArchiveBoundary({...base,starts_on:null},'UTC'),null);
assert.equal(scheduleArchiveBoundary({...base,starts_on:'invalid'},'UTC'),null);
assert.equal(scheduleItemsForView([{...base,starts_on:'2026-12-10'}],'2026-12-09','UTC',now,'today').length,0);
const recent={...base,app_completed_at:'2026-12-09T16:00:00Z'};
assert.equal(scheduleItemsForView([recent],'2026-12-09','UTC',now,'done').length,1);
assert.equal(scheduleItemsForView([{...recent,app_completed_at:null}],'2026-12-09','UTC',now,'archived').length,0);
console.log('Personal and imported schedule retention, exact boundaries, due dates, carryover and undo pass');
