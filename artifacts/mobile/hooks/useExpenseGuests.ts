import { saveRequest } from "@/lib/saveFeedback";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
export type ExpenseGuest = { id: string; name: string; household_id: string };
export function useExpenseGuests(householdId: string | null, userId: string) {
  const scope = `${userId}:${householdId}`;
  const owner = useRef(scope);owner.current = scope;
  const revision = useRef(0);
  const [snapshot, setSnapshot] = useState<{scope:string;people:ExpenseGuest[];ready:boolean;error:string|null}>({scope,people:[],ready:false,error:null});
  const refresh = useCallback(async () => {
    if (!householdId) return;
    const current = scope, started = revision.current;
    try {
    const { data, error } = await saveRequest(signal => supabase.rpc("get_expense_guests", { p_household_id: householdId }).abortSignal(signal));
    if(owner.current !== current || revision.current !== started) return;
    setSnapshot(previous=>({scope:current,people:error?(previous.scope===current?previous.people:[]):(data??[]) as ExpenseGuest[],ready:!error,error:error?"Outside people could not be loaded. Retry before adding someone.":null}));
    } catch { if(owner.current===current && revision.current===started) setSnapshot(previous=>({scope:current,people:previous.scope===current?previous.people:[],ready:false,error:"Outside people could not be confirmed. Retry before adding someone."})); }
  }, [householdId,scope]);
  useEffect(() => { void refresh(); }, [refresh]);
  const create = useCallback(async (id:string,name:string):Promise<ExpenseGuest> => {
    const current = scope;
    if(!householdId || owner.current !== current) throw new Error("Your household changed. Reopen the expense.");
    const {data,error} = await saveRequest(signal => supabase.rpc("ensure_expense_guest",{p_household_id:householdId,p_guest_id:id,p_name:name.trim()}).abortSignal(signal));
    if(owner.current !== current) throw new Error("Your household changed. Reopen the expense.");
    if(error || !data) throw new Error("This person could not be saved. Their name is kept here; retry to confirm before using them.");
    const guest=(Array.isArray(data)?data[0]:data) as ExpenseGuest;
    if(!guest || typeof guest.id!=="string" || typeof guest.name!=="string" || guest.household_id!==householdId) throw new Error("The saved person could not be confirmed. Retry before using them.");
    revision.current++;
    setSnapshot(previous=>({scope:current,people:[...(previous.scope===current?previous.people:[]).filter(person=>person.id!==guest.id),guest],ready:true,error:null}));
    return guest;
  },[householdId,scope]);
  return {people:snapshot.scope===scope?snapshot.people:[],ready:snapshot.scope===scope&&snapshot.ready,error:snapshot.scope===scope?snapshot.error:null,create,refresh};
}
