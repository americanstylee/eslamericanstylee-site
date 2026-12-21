// Time zone helpers with no library. Teachers set availability in their own time zone;
// every booking is stored as an exact moment (UTC) and shown in the viewer's time zone.

const fmtCache = new Map();
function dtf(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  }
  return fmtCache.get(tz);
}

const DOW = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function partsIn(date, tz) {
  const p = {};
  for (const x of dtf(tz).formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second, dow: DOW[p.weekday] };
}

export function offsetMinutes(tz, date) {
  const t = Math.floor(date.getTime() / 1000) * 1000;
  const p = partsIn(new Date(t), tz);
  return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - t) / 60000);
}

// Wall clock time in a zone -> exact moment. Handles daylight saving changes.
export function zonedToUtc(y, m, d, h, mi, tz) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const o1 = offsetMinutes(tz, new Date(guess));
  let t = guess - o1 * 60000;
  const o2 = offsetMinutes(tz, new Date(t));
  if (o2 !== o1) t = guess - o2 * 60000;
  return new Date(t);
}

export function addDays(y, m, d, n) {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: ((t.getUTCDay() + 6) % 7) + 1 };
}

export function dayKey(date, tz) {
  const p = partsIn(date, tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

export function startOfDay(date, tz) {
  const p = partsIn(date, tz);
  return zonedToUtc(p.y, p.m, p.d, 0, 0, tz);
}

export function fmtTime(date, tz) {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(date);
}
export function fmtDay(date, tz) {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(date);
}
export function fmtLong(date, tz) {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}
export function fmtMonth(y, m) {
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function viewerZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
}

export function zoneLabel(tz, date = new Date()) {
  const o = offsetMinutes(tz, date);
  const sign = o >= 0 ? '+' : '-';
  const a = Math.abs(o);
  const hh = Math.floor(a / 60), mm = a % 60;
  return `${tz.replace(/_/g, ' ')} (UTC${sign}${hh}${mm ? ':' + String(mm).padStart(2, '0') : ''})`;
}

const COMMON = ['Asia/Manila', 'Asia/Ho_Chi_Minh', 'Asia/Shanghai', 'Asia/Taipei', 'Asia/Hong_Kong', 'Asia/Tokyo', 'Asia/Seoul',
  'Asia/Bangkok', 'Asia/Singapore', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Riyadh', 'Europe/Moscow', 'Europe/Istanbul', 'Europe/Kyiv',
  'Europe/Berlin', 'Europe/Paris', 'Europe/London', 'America/Sao_Paulo', 'America/Bogota', 'America/New_York', 'America/Chicago',
  'America/Denver', 'America/Boise', 'America/Los_Angeles', 'Pacific/Honolulu', 'Australia/Sydney', 'UTC'];

export function zoneList(current) {
  let all = [];
  try { all = Intl.supportedValuesOf('timeZone'); } catch (e) { all = COMMON; }
  const set = new Set([current, ...COMMON, ...all].filter(Boolean));
  return [...set];
}

export function toMin(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
}
export function toHHMM(min) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

// Weekly rules [{dow:1..7, start:'09:00', end:'12:00'}] in the teacher's zone ->
// merged availability intervals [[startMs, endMs]] between fromMs and toMs.
export function availabilityIntervals(rules, tz, fromMs, toMs) {
  if (!rules || !rules.length) return [];
  const a = partsIn(new Date(fromMs - 86400000), tz);
  const b = partsIn(new Date(toMs + 86400000), tz);
  const days = Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  const raw = [];
  for (let i = 0; i <= days; i++) {
    const day = addDays(a.y, a.m, a.d, i);
    for (const r of rules) {
      if (r.dow !== day.dow) continue;
      const s = toMin(r.start), e = toMin(r.end);
      if (e <= s) continue;
      const start = zonedToUtc(day.y, day.m, day.d, Math.floor(s / 60), s % 60, tz).getTime();
      const endDay = e >= 1440 ? addDays(day.y, day.m, day.d, 1) : day;
      const em = e >= 1440 ? 0 : e;
      const end = zonedToUtc(endDay.y, endDay.m, endDay.d, Math.floor(em / 60), em % 60, tz).getTime();
      if (end > start) raw.push([start, end]);
    }
  }
  raw.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const iv of raw) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([iv[0], iv[1]]);
  }
  return merged;
}

// Open start times for a lesson of `minutes`, as Date objects, sorted.
export function openSlots({ rules, tz, minutes, fromMs, toMs, busy = [], nowMs = Date.now(), minNoticeHours = 12, stepMinutes = 30 }) {
  const earliest = nowMs + minNoticeHours * 3600000;
  const len = minutes * 60000, step = stepMinutes * 60000;
  const out = [];
  for (const [s, e] of availabilityIntervals(rules, tz, fromMs, toMs)) {
    for (let t = s; t + len <= e; t += step) {
      if (t < fromMs || t >= toMs || t < earliest) continue;
      const end = t + len;
      if (busy.some(b => t < b.end && end > b.start)) continue;
      out.push(new Date(t));
    }
  }
  return out;
}

export function isOpen(opts, startMs) {
  return openSlots({ ...opts, fromMs: startMs, toMs: startMs + 1 }).some(d => d.getTime() === startMs);
}
