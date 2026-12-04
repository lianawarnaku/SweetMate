import React from 'react';
import {useAppContext} from '@/context/AppContext';
import {RandomTaskSection} from '@/components/RandomTaskSection';
export function RandomTaskQuickAdd({token}:{token:string}){const c=useAppContext();return <RandomTaskSection composerOnly openCreateToken={token} tasks={c.randomTasks} roommates={c.roommates} chores={c.chores} currentUserId={c.currentUserId} timezone={c.householdTimezone} ready={c.randomTasksReady} loading={c.randomTasksLoading} error={c.randomTasksError} now={c.randomTasksNow} onRefresh={c.refreshRandomTasks} onCreate={c.createRandomTask} onClaim={c.claimRandomTask} onOpenChore={()=>{}}/>;}
