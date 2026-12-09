import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { partitionAlertInbox, removeCompletedOverdueAlerts, unreadNudge } from './alertInbox.ts';
import { markVisibleAlertsRead } from './alertReadState.ts';
const base={title:'Update',message:'Details',createdAt:'2026-12-09T12:00:00Z',deduplicationKey:'home:update',severity:'info'};
const alerts: Array<typeof base & { id: string; type: string; relatedEntityId?: string; readAt?: string; recipientId?: string }> = [{...base,id:'pending',type:'overdue-chore',relatedEntityId:'open'},{...base,id:'done',type:'overdue-chore',relatedEntityId:'done'},{...base,id:'done-read',type:'overdue-chore',relatedEntityId:'done',readAt:'read'},{...base,id:'old',type:'general',readAt:'read'},{...base,id:'other',type:'general',recipientId:'other'},{...base,id:'unknown',type:'overdue-chore',relatedEntityId:'not-loaded'}];
const chores=[{id:'open',completed:false},{id:'done',completed:true}];
const partition=partitionAlertInbox(alerts,'me',chores);
assert.deepEqual(partition.active.map(a=>a.id),['pending','unknown']);assert.deepEqual(partition.archived.map(a=>a.id),['old']);
assert.equal(removeCompletedOverdueAlerts(alerts,[]),alerts,'loading cannot clear alerts for unknown chores');
const marked=markVisibleAlertsRead(alerts,'me','2026-12-09T13:00:00Z');assert.equal(partitionAlertInbox(marked,'me',chores).active.length,0);assert.equal(partitionAlertInbox(marked,'me',chores).archived.length,3);
assert(!unreadNudge({id:'n',toRoommateId:'me',seen:false},'me',[{id:'nudge:n',readAt:'read'}]),'archived nudge cannot keep unread badge lit');
assert(unreadNudge({id:'n',toRoommateId:'me',seen:false},'me',[]));
// Render the real inbox with only native/network boundaries replaced. Read all
// must archive information without dismissing unresolved operational issues.
const compiled=ts.transpileModule(readFileSync('app/alerts.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
let cursor=0;const states:any[]=[];let saved=alerts;const issue={key:'failed-save',attentionRequired:true};
const jsx=(type:any,props:any)=>({type,props});const context={currentUserId:'me',householdId:'home',roommates:[],chores,householdTimezone:'UTC',get appAlerts(){return saved;},markAlertRead:(id:string)=>{saved=saved.map(a=>a.id===id?{...a,readAt:'read'}:a);},markAllAlertsRead:()=>{saved=markVisibleAlertsRead(saved,'me','read');}};
const modules:any={react:{useCallback:(fn:any)=>fn,useEffect:()=>{},useRef:(current:any)=>({current}),useState:(initial:any)=>{const i=cursor++;if(!(i in states))states[i]=initial;return[states[i],(value:any)=>states[i]=typeof value==='function'?value(states[i]):value];},useSyncExternalStore:(_:any,get:any)=>get()},'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{ScrollView:'ScrollView',View:'View',Text:'Text',TouchableOpacity:'TouchableOpacity',StyleSheet:{create:(s:any)=>s}},'@/lib/alertInbox':{partitionAlertInbox},'@/components/SaveFeedbackNotice':{SaveFeedbackNotice:'SaveFeedbackNotice'},'@/lib/saveFeedback':{saveFeedback:{subscribe:()=>{},getSnapshot:()=>({scope:'me:home',issues:[issue]})}},'@/lib/navigation':{backWithFallback:()=>{}},'@/hooks/useChoreChartReview':{useChoreChartReview:()=>({review:null})},'@/components/ChoreChartApprovalSuccess':{ChoreChartApprovalSuccessModal:'SuccessModal'},'@/components/ChartApprovalStatus':{ChartApprovalStatus:'ChartApprovalStatus'},'@expo/vector-icons':{Feather:'Feather'},'expo-router':{router:{push:()=>{}}},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,bottom:0})},'@/constants/colors':{useTheme:()=>({primary:'pink'})},'@/context/AppContext':{useAppContext:()=>context},'@/lib/choreChart':{},'@/lib/choreClock':{choreNow:()=>new Date()},'@/lib/haptics':{error:()=>{}},'@/hooks/useConfirm':{useConfirm:()=>({info:()=>{}})}};
const exports:any={};runInNewContext(compiled,{exports,Date,require:(name:string)=>{assert(name in modules,name);return modules[name];}});
const render=()=>{cursor=0;return exports.default();};function nodes(v:any):any[]{if(!v||typeof v!=='object')return[];if(Array.isArray(v))return v.flatMap(nodes);return[v,...nodes(v.props?.children)];}function text(v:any):string{return typeof v==='string'||typeof v==='number'?String(v):Array.isArray(v)?v.map(text).join(''):v?text(v.props?.children):'';}
let tree=render();assert(nodes(tree).some(n=>n.type==='SaveFeedbackNotice'&&n.props.inbox),'unresolved issue belongs to active Alerts');
const readAll=nodes(tree).find(n=>n.type==='TouchableOpacity'&&text(n)==='Read all');assert(readAll);readAll.props.onPress();tree=render();
assert(nodes(tree).some(n=>n.type==='SaveFeedbackNotice'),'Read all cannot archive an unresolved app issue');
assert(!nodes(tree).some(n=>n.props?.accessibilityLabel==='Unread Update'));
const archive=nodes(tree).find(n=>n.props?.accessibilityLabel==='Archived alerts, 3');assert(archive);archive.props.onPress();tree=render();assert(nodes(tree).filter(n=>n.type==='TouchableOpacity'&&n.props.accessibilityLabel==='Update').length===3,'archive remains reviewable');
assert.equal(issue.attentionRequired,true);
console.log('Read alerts archive, completed overdue alerts disappear, unknown chores remain safe, and unresolved issues stay active after Read all.');
