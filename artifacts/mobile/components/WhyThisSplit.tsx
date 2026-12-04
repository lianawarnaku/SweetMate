import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '@/constants/colors';
import { GlassButton } from '@/components/GlassButton';
import { explainChoreSplit } from '@/lib/choreSplitExplanation';

type Props = Parameters<typeof explainChoreSplit>[0] & { onReviewPreferences?: () => void };
const dateLabel = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function AssignmentRules({ rules }: { rules: Array<{ id: string; title: string; text: string }> }) {
  const colors = useTheme();
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const groups = [...new Set(rules.map(rule => rule.text))].map(text => ({ text, tasks: rules.filter(rule => rule.text === text) }));
  return <>{groups.map(group => {
    const open = expandedGroups.includes(group.text);
    const rooms = group.tasks.map(task => /\((Bathroom \d+)\)/.exec(task.title)?.[1]);
    const label = rooms[0] && rooms.every(room => room === rooms[0]) ? rooms[0] : group.text.startsWith('Fixed') ? 'Fixed assignments' : 'Shared chores';
    return <View key={group.text} style={styles.rule}>
      <Text style={[styles.member,{ color: colors.foreground }]}>{label}</Text>
      <Text style={[styles.body,{ color: colors.mutedForeground }]}>{group.text}</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${open ? 'Hide' : 'Show'} ${group.tasks.length} chores for ${label}`} onPress={() => setExpandedGroups(current => open ? current.filter(text => text !== group.text) : [...current,group.text])} style={styles.linkTarget}><Text style={[styles.link,{ color: colors.foreground }]}>{open ? 'Hide chores' : `See ${group.tasks.length} ${group.tasks.length === 1 ? 'chore' : 'chores'}`}</Text></TouchableOpacity>
      {open && group.tasks.map(task => <Text key={task.id} style={[styles.body,{ color: colors.mutedForeground }]}>{task.title}</Text>)}
    </View>;
  })}</>;
}

export function WhyThisSplit({ onReviewPreferences, ...input }: Props) {
  const colors = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [openMember, setOpenMember] = useState<string | null>(input.members[0]?.id ?? null);
  const [showUnits, setShowUnits] = useState(false);
  const [fullRotations, setFullRotations] = useState<string[]>([]);
  const result = useMemo(() => { try { return explainChoreSplit(input); } catch { return null; } }, [input.payload,input.members,input.chores,input.now,input.householdId,input.timezone,input.dayPreferences]);
  const text = { color: colors.foreground };
  const muted = { color: colors.mutedForeground };
  return <View style={[styles.section,{ backgroundColor: colors.card, borderColor: colors.border }]}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Why this split?" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.heading}>
      <Feather name="users" size={18} color={colors.foreground} /><Text style={[styles.title,text]}>Why this split?</Text><Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.foreground} />
    </TouchableOpacity>
    {expanded && <View>
      <View style={styles.copy}>
        <Text style={[styles.body,text]}>We balance difficulty and frequency, then rotate chores among the people eligible to do them.</Text>
        <Text style={[styles.body,muted]}>Individual weeks can differ. The weekly average estimates ongoing effort across the rotation, including retained chores. Equal effort isn’t guaranteed.</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: showUnits }} onPress={() => setShowUnits(!showUnits)} style={styles.linkTarget}><Text style={[styles.link,text]}>What is an effort unit?</Text></TouchableOpacity>
        {showUnits && <Text style={[styles.body,muted]}>Each occurrence contributes its difficulty rating, from 1 to 5. A difficulty-2 chore done daily contributes 14 units per week. Units estimate relative effort; they aren’t minutes or reward points. One-off chores can make a single week busier.</Text>}
        {result && <Text style={[styles.small,muted]}>Week of {dateLabel(result.startsOn)}–{dateLabel(result.endsOn)} · Effort units</Text>}
      </View>
      {!result ? <Text accessibilityRole="alert" style={[styles.copy,styles.body,muted]}>Rebuild the chart to calculate its assignments and effort estimates.</Text> : <>
        <View style={[styles.row, { borderColor: colors.border }]}><Text style={[styles.name,styles.small,muted]}>Sweetmate</Text><Text style={[styles.metric,styles.small,muted]}>Week effort</Text><Text style={[styles.metric,styles.small,muted]}>Weekly avg.</Text></View>
        {result.members.map(member => { const open = openMember === member.id; const full = fullRotations.includes(member.id); return <View key={member.id}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${member.name}, ${member.weekEffort.toFixed(1)} effort units for the displayed week, ${member.weeklyAverage.toFixed(1)} weekly average`} accessibilityState={{ expanded: open }} onPress={() => setOpenMember(open ? null : member.id)} style={[styles.row,{borderColor: colors.border}]}>
            <Text style={[styles.name,styles.member,text]}>{member.name}</Text><Text style={[styles.metric,styles.member,text]}>{member.weekEffort.toFixed(1)}</Text><Text style={[styles.metric,styles.body,muted]}>{member.weeklyAverage.toFixed(1)}</Text><Feather name={open ? 'chevron-up':'chevron-down'} size={12} color={colors.mutedForeground}/>
          </TouchableOpacity>
          {open && <View style={styles.copy}>
            <Text style={[styles.label,muted]}>UPCOMING TURNS</Text>
            {(full ? member.turns.slice(0, 30) : member.turns.slice(0,3)).map(turn => <View key={turn.id} style={styles.turn}><Text style={[styles.date,styles.small,muted]}>{dateLabel(turn.date)}</Text><Text style={[styles.name,styles.body,text]}>{turn.title}</Text></View>)}
            {!member.turns.length && <Text style={[styles.body,muted]}>No upcoming turns in the projected schedule.</Text>}
            {member.turns.length > 3 && <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: full }} onPress={() => setFullRotations(current => full ? current.filter(id => id !== member.id) : [...current,member.id])} style={styles.linkTarget}><Text style={[styles.link,text]}>{full ? 'Show next three turns' : 'View rotation'}</Text></TouchableOpacity>}
            {full && member.turns.length > 30 && <Text style={[styles.small,muted]}>Showing the next 30 turns.</Text>}
            <Text style={[styles.label,muted]}>RULES BEHIND THESE ASSIGNMENTS</Text>
            <AssignmentRules rules={member.rules} />
            {!member.rules.length && <Text style={[styles.body,muted]}>No eligible assignments in this proposal.</Text>}
          </View>}
        </View>; })}
      </>}
      {onReviewPreferences && <View style={styles.copy}><GlassButton tone="neutral" onPress={onReviewPreferences} accessibilityLabel="Review assignment preferences"><Text style={[styles.member,text]}>Review assignment preferences</Text></GlassButton></View>}
    </View>}
  </View>;
}
const styles=StyleSheet.create({
  section:{borderWidth:1,borderRadius:18,overflow:'hidden'},heading:{minHeight:56,padding:16,flexDirection:'row',alignItems:'center',gap:10},title:{flex:1,fontFamily:'Inter_600SemiBold',fontSize:16},
  copy:{padding:16,gap:10},body:{fontFamily:'Inter_400Regular',fontSize:13,lineHeight:20},small:{fontFamily:'Inter_400Regular',fontSize:12,lineHeight:18},link:{fontFamily:'Inter_500Medium',fontSize:13,textDecorationLine:'underline'},linkTarget:{minHeight:44,justifyContent:'center'},
  row:{borderTopWidth:StyleSheet.hairlineWidth,paddingHorizontal:16,paddingVertical:14,flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},name:{flex:1,minWidth:65},metric:{width:70,textAlign:'right',fontVariant:['tabular-nums']},member:{fontFamily:'Inter_600SemiBold',fontSize:13,lineHeight:20},label:{fontFamily:'Inter_500Medium',fontSize:11,letterSpacing:.6,marginTop:8},turn:{flexDirection:'row',alignItems:'flex-start',gap:10},date:{width:50},rule:{gap:3,marginTop:4},
});
