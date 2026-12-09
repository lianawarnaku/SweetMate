import type { PersonalScheduleItem } from './personalSchedule';

export type AppleCalendarSource = { id: string; title: string; account: string };
export type AppleCalendarEvent = {
  id: string; calendarId: string; title: string; startDate: string | Date; endDate: string | Date;
  allDay?: boolean; timeZone?: string; originalStartDate?: string | Date; recurrenceRule?: unknown;
  isDetached?: boolean; status?: string;
};
export type AppleCalendarPermission = { granted: boolean; canAskAgain: boolean };
export type AppleCalendarAdapter = {
  supported: boolean;
  permission: (request: boolean) => Promise<AppleCalendarPermission>;
  calendars: () => Promise<AppleCalendarSource[]>;
  events: (ids: string[], start: Date, end: Date) => Promise<AppleCalendarEvent[]>;
};
export type AppleCalendarSnapshot = {
  ready: boolean; busy: boolean; enabled: boolean; granted: boolean; canAskAgain: boolean;
  calendarIds: string[]; calendars: AppleCalendarSource[]; items: PersonalScheduleItem[];
  completed: Record<string, string>; syncedAt: string | null; error: string | null;
};
type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };
const DAY = 86400000;
function dateOnly(date: Date, timezone?: string) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date); }
  catch { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
}
export function appleScheduleItem(event: AppleCalendarEvent, userId: string, completed: Record<string, string>): PersonalScheduleItem | null {
  const start = new Date(event.startDate), end = new Date(event.endDate);
  if (!event.id || !event.calendarId || !Number.isFinite(+start) || !Number.isFinite(+end) || +end <= +start || event.status === 'canceled' || event.status === 'cancelled') return null;
  const recurring = Boolean(event.recurrenceRule || event.isDetached);
  const original = new Date(event.originalStartDate ?? event.startDate);
  const occurrence = recurring ? (Number.isFinite(+original) ? original : start).toISOString() : '';
  const id = `apple:${encodeURIComponent(event.calendarId)}:${encodeURIComponent(event.id)}:${occurrence}`;
  return { id, user_id: userId, source: 'apple-event', resource_id: event.calendarId, provider_id: event.id,
    title: event.title?.trim() || 'Untitled event', starts_at: event.allDay ? null : start.toISOString(), ends_at: event.allDay ? null : end.toISOString(),
    starts_on: event.allDay ? dateOnly(start, event.timeZone) : null, ends_on: event.allDay ? dateOnly(end, event.timeZone) : null,
    busy: false, link: null, app_completed_at: completed[id] ?? null, override_start: null, override_end: null, period_override: null };
}

/** Import-only local store. No calendar write methods or server uploads. */
export class AppleCalendarStore {
  private value: AppleCalendarSnapshot = { ready: false, busy: false, enabled: false, granted: false, canAskAgain: true, calendarIds: [], calendars: [], items: [], completed: {}, syncedAt: null, error: null };
  private listeners = new Set<() => void>();
  private initialized: Promise<void> | null = null;
  private generation = 0;
  private writes: Promise<unknown> = Promise.resolve();
  private requestedDay: string | undefined;
  private completionIntents = new Map<string, number>();
  private readonly key: string;
  private userId: string;
  readonly adapter: AppleCalendarAdapter;
  private storage: Storage;
  private now: () => Date;
  constructor(userId: string, scope: string, adapter: AppleCalendarAdapter, storage: Storage, now = () => new Date()) {
    this.userId = userId; this.adapter = adapter; this.storage = storage; this.now = now;
    this.key = `sweetmate:apple-calendar:v1:${scope}`;
  }
  getSnapshot = () => this.value;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(patch: Partial<AppleCalendarSnapshot>) { this.value = { ...this.value, ...patch }; this.listeners.forEach(listener => listener()); }
  private persist() {
    const { enabled, calendarIds, items, completed, syncedAt } = this.value;
    const json = JSON.stringify({ version: 1, enabled, calendarIds, items, completed, syncedAt });
    const next = this.writes.catch(() => {}).then(() => this.storage.setItem(this.key, json));
    this.writes = next;
    return next;
  }
  initialize = () => {
    if (!this.initialized) this.initialized = this.load();
    return this.initialized;
  };
  private async load() {
    if (!this.adapter.supported) { this.publish({ ready: true }); return; }
    try {
      const permission = await this.adapter.permission(false);
      const raw = await this.storage.getItem(this.key);
      const saved = raw ? JSON.parse(raw) : null;
      const calendarIds: string[] = saved?.version === 1 && Array.isArray(saved.calendarIds) ? saved.calendarIds.filter((id: unknown) => typeof id === 'string') : [];
      const completed = saved?.completed && typeof saved.completed === 'object' && !Array.isArray(saved.completed)
        ? Object.fromEntries(Object.entries(saved.completed).filter(([id, stamp]) => id.startsWith('apple:') && typeof stamp === 'string' && Number.isFinite(Date.parse(stamp)))) as Record<string,string> : {};
      const enabled = saved?.enabled === true && permission.granted && calendarIds.length > 0;
      const items = enabled && Array.isArray(saved.items) ? saved.items.filter((item: PersonalScheduleItem) => item && item.source === 'apple-event' && item.user_id === this.userId && calendarIds.includes(item.resource_id) && typeof item.id === 'string' && item.id.startsWith('apple:') && typeof item.title === 'string') : [];
      this.publish({ ready: true, ...permission, enabled, calendarIds: permission.granted ? calendarIds : [], items, completed, syncedAt: saved?.syncedAt ?? null });
      if (saved?.enabled && !permission.granted) await this.persist();
    } catch { this.publish({ ready: true, error: 'Apple Calendar settings could not load. Try again.' }); }
  }
  /** Only the explicit Connect action requests permission. */
  connect = async () => {
    await this.initialize();
    if (!this.adapter.supported) throw new Error('Apple Calendar imports are available on iPhone and iPad.');
    const token = ++this.generation;
    this.publish({ busy: true, error: null });
    try {
      const permission = await this.adapter.permission(true);
      if (token !== this.generation) return;
      this.publish(permission);
      if (!permission.granted) {
        this.publish({ enabled: false, calendarIds: [], items: [] });
        await this.persist();
        throw new Error('Allow full calendar access in iPhone Settings to import your events.');
      }
      const calendars = await this.adapter.calendars();
      if (token === this.generation) this.publish({ calendars });
    } catch (error) { if (token === this.generation) this.publish({ error: error instanceof Error ? error.message : 'Apple calendars could not load.' }); throw error; }
    finally { if (token === this.generation) this.publish({ busy: false }); }
  };
  configure = async (ids: string[]) => {
    await this.initialize();
    if (!this.value.granted) throw new Error('Connect Apple Calendar first.');
    const allowed = new Set(this.value.calendars.map(calendar => calendar.id));
    const calendarIds = [...new Set(ids)].filter(id => allowed.has(id));
    if (!calendarIds.length) throw new Error('Choose at least one calendar.');
    ++this.generation;
    this.publish({ calendarIds, enabled: true, busy: false, items: this.value.items.filter(item => calendarIds.includes(item.resource_id)), error: null });
    try { await this.persist(); await this.refresh(); }
    catch (error) { this.publish({ error: 'Apple Calendar settings could not be saved. Try again.' }); throw error; }
  };
  disconnect = async () => {
    await this.initialize();
    ++this.generation;
    this.publish({ enabled: false, calendarIds: [], items: [], completed: {}, syncedAt: null, error: null, busy: false });
    try { await this.persist(); } catch (error) { this.publish({ error: 'Importing stopped, but the setting could not be saved. Try stopping again.' }); throw error; }
  };
  refresh = async (day?: string) => {
    await this.initialize();
    if (!this.adapter.supported || !this.value.enabled) return;
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) this.requestedDay = day;
    const token = ++this.generation;
    this.publish({ busy: true, error: null });
    try {
      const permission = await this.adapter.permission(false);
      if (token !== this.generation) return;
      this.publish(permission);
      if (!permission.granted) {
        this.publish({ enabled: false, calendarIds: [], items: [], error: 'Apple Calendar access was removed. Reconnect to import events.' });
        await this.persist(); return;
      }
      const calendars = await this.adapter.calendars();
      if (token !== this.generation) return;
      const ids = this.value.calendarIds.filter(id => calendars.some(calendar => calendar.id === id));
      const now = +this.now(), start = new Date(now - 8*DAY), end = new Date(now + 46*DAY);
      const ranges = [[start, end]];
      const selected = this.requestedDay ? Date.parse(`${this.requestedDay}T12:00:00`) : now;
      if (Number.isFinite(selected) && (selected < +start + DAY || selected > +end - DAY)) ranges.push([new Date(selected-8*DAY), new Date(selected+8*DAY)]);
      const batches = ids.length ? await Promise.all(ranges.map(([from,to]) => this.adapter.events(ids,from,to))) : [];
      if (token !== this.generation) return;
      // Keep archived imports outside the authoritative fetch windows. Deleted or
      // moved events within a fetched window are still replaced by provider truth.
      const retained = this.value.items.filter(item => {
        if (!ids.includes(item.resource_id)) return false;
        const start = Date.parse(item.starts_at ?? `${item.starts_on}T00:00:00`);
        const end = Date.parse(item.ends_at ?? `${item.ends_on ?? item.starts_on}T00:00:00`);
        return Number.isFinite(start) && !ranges.some(([from, to]) => start < +to && Math.max(start, Number.isFinite(end) ? end : start) >= +from);
      });
      const imported = batches.flat().map(event => appleScheduleItem(event, this.userId, this.value.completed)).filter((item): item is PersonalScheduleItem => item !== null && ids.includes(item.resource_id)).map(item => [item.id,item] as const);
      const items = [...new Map([...retained.map(item => [item.id, item] as const), ...imported]).values()];
      // Keep completion records bounded while retaining recent out-of-window occurrences.
      const live = new Set(items.map(item => item.id));
      const completed = Object.fromEntries(Object.entries(this.value.completed).filter(([id,stamp]) => live.has(id) || Date.parse(stamp) > now - 90*DAY));
      this.publish({ calendars, calendarIds: ids, enabled: ids.length > 0, items, completed, syncedAt: this.now().toISOString() });
      await this.persist();
    } catch (error) {
      if (token === this.generation) this.publish({ error: 'Apple events could not refresh. Your last imported events are still shown.' });
    } finally { if (token === this.generation) this.publish({ busy: false }); }
  };
  complete = async (id: string, checked: boolean) => {
    await this.initialize();
    if (!this.value.enabled || !this.value.items.some(item => item.id === id)) throw new Error('This Apple event is no longer available. Refresh your schedule.');
    const before = this.value;
    const intent = (this.completionIntents.get(id) ?? 0) + 1;
    this.completionIntents.set(id, intent);
    const stamp = checked ? this.now().toISOString() : null;
    const completed = { ...before.completed }; if (stamp) completed[id] = stamp; else delete completed[id];
    this.publish({ completed, items: before.items.map(item => item.id === id ? { ...item, app_completed_at: stamp } : item), error: null });
    try { await this.persist(); }
    catch (error) {
      if (this.completionIntents.get(id) === intent && this.value.enabled) {
        const restored = { ...this.value.completed };
        if (before.completed[id]) restored[id] = before.completed[id]; else delete restored[id];
        this.publish({ completed: restored, items: this.value.items.map(item => item.id === id ? { ...item, app_completed_at: before.completed[id] ?? null } : item), error: 'The Apple event checkmark could not be saved. Try again.' });
        await this.persist().catch(() => {});
      }
      throw error;
    }
  };
}
