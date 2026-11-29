/**
 * Quick-capture parser for Thai and English. Offline, rule-based, no dependencies.
 *
 *   "พรุ่งนี้ 9 โมง ส่งงาน #SE"  ->  title "ส่งงาน", date tomorrow, 09:00, project SE
 *   "ศุกร์หน้า บ่าย 2 ประชุมกลุ่ม" -> Friday of next week, 14:00
 *   "submit lab fri 11:59pm"       -> Friday, 23:59
 *
 * Rules (from docs/product: the AI safety rules apply here too):
 * - never invent a date or time that isn't written
 * - every match becomes a "chip" the user can see and switch off before saving
 *
 * Self-contained on purpose (no "@/..." imports) so `node --test` can run it directly.
 */

export type ChipKind = "date" | "time" | "project" | "priority";

export interface Chip {
  kind: ChipKind;
  /** range in the original text */
  start: number;
  end: number;
  text: string;
  /** remove the matched words from the title (false for a project named in plain text) */
  strip: boolean;
}

export interface ParsedCapture {
  title: string;
  date: string | null; // YYYY-MM-DD
  startTime: string | null; // HH:mm
  endTime: string | null;
  projectId: string | null;
  /** 0 = none, 1 = urgent … 4 = low (written as !1 … !4) */
  priority: 0 | 1 | 2 | 3 | 4;
  /** true when only a time was written and the date was assumed to be today */
  dateInferred: boolean;
  chips: Chip[];
}

export interface ProjectRef {
  id: string;
  name: string;
  code?: string;
}

export interface ParseOptions {
  now?: Date;
  /** `code` is a subject's course code ("SE101"); it matches #se101 exactly, or "SE101" written as a word */
  projects?: ProjectRef[];
  /** kinds the user switched off: their words stay in the title */
  skip?: Iterable<ChipKind>;
}

/* ---------------- helpers ---------------- */

const pad = (n: number) => String(n).padStart(2, "0");
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const hm = (h: number, m = 0) => `${pad(h)}:${pad(m)}`;

/** Thai digits -> Arabic and lowercase, keeping every index in place. */
const normalize = (s: string) => s.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).toLowerCase();

const TH_NUM: Record<string, number> = {
  หนึ่ง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบ: 10, สิบเอ็ด: 11, สิบสอง: 12,
};
const NUM = "(\\d{1,2}|สิบเอ็ด|สิบสอง|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ)";
const toNum = (s: string | undefined) => (s === undefined ? NaN : /^\d+$/.test(s) ? Number(s) : (TH_NUM[s] ?? NaN));

const TH_MONTHS: [string, number][] = [
  ["มกราคม", 1], ["กุมภาพันธ์", 2], ["มีนาคม", 3], ["เมษายน", 4], ["พฤษภาคม", 5], ["มิถุนายน", 6],
  ["กรกฎาคม", 7], ["สิงหาคม", 8], ["กันยายน", 9], ["ตุลาคม", 10], ["พฤศจิกายน", 11], ["ธันวาคม", 12],
  ["ม.ค.", 1], ["ก.พ.", 2], ["มี.ค.", 3], ["เม.ย.", 4], ["พ.ค.", 5], ["มิ.ย.", 6],
  ["ก.ค.", 7], ["ส.ค.", 8], ["ก.ย.", 9], ["ต.ค.", 10], ["พ.ย.", 11], ["ธ.ค.", 12],
];
const EN_MONTHS: [string, number][] = [
  ["january", 1], ["february", 2], ["march", 3], ["april", 4], ["june", 6], ["july", 7],
  ["august", 8], ["september", 9], ["october", 10], ["november", 11], ["december", 12],
  ["jan", 1], ["feb", 2], ["mar", 3], ["apr", 4], ["may", 5], ["jun", 6], ["jul", 7],
  ["aug", 8], ["sept", 9], ["sep", 9], ["oct", 10], ["nov", 11], ["dec", 12],
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TH_MONTH_RE = TH_MONTHS.map(([n]) => esc(n)).join("|");
const EN_MONTH_RE = EN_MONTHS.map(([n]) => n).join("|");
const monthOf = (s: string) =>
  (TH_MONTHS.find(([n]) => n === s) ?? EN_MONTHS.find(([n]) => n === s.replace(/\.$/, "")))?.[1] ?? NaN;

// 0 = Sunday
const TH_DAYS: [string, number][] = [
  ["อาทิตย์", 0], ["จันทร์", 1], ["อังคาร", 2], ["พุธ", 3], ["พฤหัสบดี", 4], ["พฤหัส", 4], ["ศุกร์", 5], ["เสาร์", 6],
];
const TH_DAY_RE = TH_DAYS.map(([n]) => n).join("|");
const EN_DAYS: [string, number][] = [
  ["sunday", 0], ["monday", 1], ["tuesday", 2], ["wednesday", 3], ["thursday", 4], ["friday", 5], ["saturday", 6],
  ["sun", 0], ["mon", 1], ["tues", 2], ["tue", 2], ["wed", 3], ["thurs", 4], ["thur", 4], ["thu", 4], ["fri", 5], ["sat", 6],
];
const EN_DAY_RE = EN_DAYS.map(([n]) => n).join("|");

/** Thai clock words: "9 โมง" 09:00, "4 โมงเย็น" 16:00, "2 โมงเช้า" 08:00 (old style), bare 1–5 โมง = afternoon. */
function hourFromMong(h: number, qual?: string) {
  if (qual === "เย็น") return h <= 6 ? h + 12 : h;
  if (qual === "เช้า") return h <= 5 ? h + 6 : h;
  if (h === 12) return 12;
  return h >= 1 && h <= 5 ? h + 12 : h;
}

/** Next date with that weekday, today included. */
const upcoming = (now: Date, dow: number) => addDays(now, (dow - now.getDay() + 7) % 7);
/** Monday that starts next week (weeks start on Monday, as in Thai calendars). */
const nextMonday = (now: Date) => upcoming(addDays(now, 1), 1);
/** "ศุกร์หน้า" / "next friday": that weekday in next week. */
const inNextWeek = (now: Date, dow: number) => addDays(nextMonday(now), (dow + 6) % 7);

function resolveYear(y: string | undefined, month: number, day: number, now: Date) {
  if (y) {
    let year = Number(y);
    if (y.length === 2) year = year >= 60 ? 2500 + year - 543 : 2000 + year; // "69" = พ.ศ. 2569
    else if (year > 2400) year -= 543; // Buddhist Era
    return year;
  }
  // a date without a year that already passed means next year
  return new Date(now.getFullYear(), month - 1, day) < addDays(now, 0) ? now.getFullYear() + 1 : now.getFullYear();
}

function validDate(y: number, m: number, d: number) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 ? dt : null;
}

/* ---------------- matchers ---------------- */

interface Hit {
  start: number;
  end: number;
}

function firstMatch(re: RegExp, s: string, taken: Hit[]) {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = g.exec(s))) {
    if (!m[0].length) {
      g.lastIndex++;
      continue;
    }
    const start = m.index;
    const end = start + m[0].length;
    if (!taken.some((t) => start < t.end && end > t.start)) return m;
  }
  return null;
}

const PREFIX_DATE = "(?:วันที่\\s*|ภายใน\\s*|ก่อน\\s*|by\\s+|on\\s+|due\\s+)?";
const PREFIX_TIME = "(?:ตอน\\s*|เวลา\\s*|at\\s+|@\\s*)?";

type DateRule = [RegExp, (m: RegExpExecArray, now: Date) => Date | null];

const DATE_RULES: DateRule[] = [
  // 12/3, 12/3/2569, 12/03/26  (day/month, as written in Thailand)
  [new RegExp(`${PREFIX_DATE}(?<![\\d/])(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{4}|\\d{2}))?(?![\\d/])`), (m, now) => {
    const d = Number(m[1]), mo = Number(m[2]);
    return validDate(resolveYear(m[3], mo, d, now), mo, d);
  }],
  // 12 มี.ค., 12 มีนาคม 2569, 12 mar
  [new RegExp(`${PREFIX_DATE}(\\d{1,2})\\s*(${TH_MONTH_RE}|(?:${EN_MONTH_RE})\\b\\.?)\\s*(\\d{4})?`), (m, now) => {
    const d = Number(m[1]), mo = monthOf(m[2]);
    return validDate(resolveYear(m[3], mo, d, now), mo, d);
  }],
  // mar 12, march 12 2027
  [new RegExp(`${PREFIX_DATE}\\b(${EN_MONTH_RE})\\.?\\s+(\\d{1,2})\\b(?:,?\\s*(\\d{4}))?`), (m, now) => {
    const mo = monthOf(m[1]), d = Number(m[2]);
    return validDate(resolveYear(m[3], mo, d, now), mo, d);
  }],
  // วันศุกร์, วันอาทิตย์หน้า ("วัน" makes it a weekday, never "week")
  [new RegExp(`${PREFIX_DATE}วัน(${TH_DAY_RE})(นี้|หน้า)?`), (m, now) => {
    const dow = TH_DAYS.find(([n]) => n === m[1])![1];
    return m[2] === "หน้า" ? inNextWeek(now, dow) : upcoming(now, dow);
  }],
  // สัปดาห์หน้า / อาทิตย์หน้า / next week -> Monday of next week
  [/(?:(?<!วัน)(?:สัปดาห์|อาทิตย์)หน้า|\bnext\s+week\b)/, (_m, now) => nextMonday(now)],
  // ศุกร์, ศุกร์นี้, ศุกร์หน้า
  [new RegExp(`${PREFIX_DATE}(${TH_DAY_RE})(นี้|หน้า)?`), (m, now) => {
    const dow = TH_DAYS.find(([n]) => n === m[1])![1];
    return m[2] === "หน้า" ? inNextWeek(now, dow) : upcoming(now, dow);
  }],
  // fri, this friday, next friday
  [new RegExp(`${PREFIX_DATE}\\b(?:(next|this)\\s+)?(${EN_DAY_RE})\\b`), (m, now) => {
    const dow = EN_DAYS.find(([n]) => n === m[2])![1];
    return m[1] === "next" ? inNextWeek(now, dow) : upcoming(now, dow);
  }],
  // อีก 3 วัน, ในอีก 2 วัน, in 3 days
  [new RegExp(`(?:ใน)?อีก\\s*${NUM}\\s*วัน|\\bin\\s+(\\d{1,3})\\s+days?\\b`), (m, now) => {
    const n = toNum(m[1] ?? m[2]);
    return Number.isNaN(n) ? null : addDays(now, n);
  }],
  // วันนี้, เย็นนี้, คืนนี้, พรุ่งนี้, มะรืน
  [new RegExp(`${PREFIX_DATE}(วันนี้|คืนนี้|เย็นนี้|พรุ่งนี้|มะรืน(?:นี้)?)`), (m, now) =>
    addDays(now, m[1].startsWith("พรุ่ง") ? 1 : m[1].startsWith("มะรืน") ? 2 : 0),
  ],
  [new RegExp(`${PREFIX_DATE}\\b(day after tomorrow|tomorrow|tmrw|tmr|today|tonight|tdy)\\b`), (m, now) => {
    const w = m[1];
    return addDays(now, w.startsWith("day") ? 2 : ["tomorrow", "tmrw", "tmr"].includes(w) ? 1 : 0);
  }],
];

const half = (x?: string) => (x && x.includes("ครึ่ง") ? 30 : 0);
type TimeRule = [RegExp, (m: RegExpExecArray) => [string, string | null] | null];

const TIME_RULES: TimeRule[] = [
  // 9:00-11:30, 14.00 ถึง 16.00 น.
  [new RegExp(`${PREFIX_TIME}(\\d{1,2})[:.](\\d{2})\\s*(?:-|–|ถึง|to)\\s*(\\d{1,2})[:.](\\d{2})(?:\\s*น\\.?)?`), (m) => {
    const [h1, m1, h2, m2] = [m[1], m[2], m[3], m[4]].map(Number);
    return h1 <= 23 && h2 <= 23 && m1 < 60 && m2 < 60 ? [hm(h1, m1), hm(h2, m2)] : null;
  }],
  // 9-11 โมง, บ่าย 1-3 โมง
  [new RegExp(`${PREFIX_TIME}(บ่าย\\s*)?${NUM}\\s*(?:-|–|ถึง)\\s*${NUM}\\s*โมง(เช้า|เย็น)?`), (m) => {
    const a = toNum(m[2]), b = toNum(m[3]);
    if (Number.isNaN(a) || Number.isNaN(b)) return null;
    const conv = (h: number) => (m[1] ? (h === 12 ? 12 : h + 12) : hourFromMong(h, m[4]));
    return [hm(conv(a)), hm(conv(b))];
  }],
  [new RegExp(`${PREFIX_TIME}เที่ยงคืน`), () => ["00:00", null]],
  [new RegExp(`${PREFIX_TIME}เที่ยง(?:ตรง|วัน)?(\\s*ครึ่ง)?`), (m) => [hm(12, half(m[1])), null]],
  [/\b(?:at\s+)?(noon|midnight)\b/, (m) => [m[1] === "noon" ? "12:00" : "00:00", null]],
  // บ่ายโมง, บ่าย 2, บ่ายสองโมงครึ่ง
  [new RegExp(`${PREFIX_TIME}บ่าย\\s*(?:${NUM}(?:\\s*โมง)?|โมง)(\\s*ครึ่ง)?`), (m) => {
    const h = m[1] ? toNum(m[1]) : 1;
    return Number.isNaN(h) || h > 6 ? null : [hm(h === 12 ? 12 : 12 + h, half(m[2])), null];
  }],
  // 2 ทุ่ม = 20:00
  [new RegExp(`${PREFIX_TIME}${NUM}\\s*ทุ่ม(\\s*ครึ่ง)?`), (m) => {
    const h = toNum(m[1]);
    return h >= 1 && h <= 5 ? [hm(18 + h, half(m[2])), null] : null;
  }],
  // ตี 2 = 02:00
  [new RegExp(`${PREFIX_TIME}ตี\\s*${NUM}(\\s*ครึ่ง)?`), (m) => {
    const h = toNum(m[1]);
    return h >= 1 && h <= 5 ? [hm(h, half(m[2])), null] : null;
  }],
  // 9 โมง, 4 โมงเย็น, 10 โมงครึ่ง
  [new RegExp(`${PREFIX_TIME}${NUM}\\s*โมง(เช้า|เย็น|ตรง)?(\\s*ครึ่ง)?`), (m) => {
    const h = toNum(m[1]);
    return h >= 1 && h <= 12 ? [hm(hourFromMong(h, m[2]), half(m[3])), null] : null;
  }],
  // 11:59pm, 9am, 9 pm
  [new RegExp(`${PREFIX_TIME}\\b(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\b`), (m) => {
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    if (h < 1 || h > 12 || min > 59) return null;
    if (m[3] === "pm" && h !== 12) h += 12;
    if (m[3] === "am" && h === 12) h = 0;
    return [hm(h, min), null];
  }],
  // 14:00
  [new RegExp(`${PREFIX_TIME}(?<![\\d/.:])(\\d{1,2}):(\\d{2})(?![\\d/.:])(?:\\s*น\\.?)?`), (m) => {
    const h = Number(m[1]), min = Number(m[2]);
    return h <= 23 && min < 60 ? [hm(h, min), null] : null;
  }],
  // 14.30 น., ตอน 9.30 — a bare "3.10" is more likely a version or a score than a time
  [/(?:(?:ตอน|เวลา)\s*(\d{1,2})\.(\d{2})(?:\s*น\.?)?|(?<![\d/.])(\d{1,2})\.(\d{2})\s*น\.?)/, (m) => {
    const h = Number(m[1] ?? m[3]), min = Number(m[2] ?? m[4]);
    return h <= 23 && min < 60 ? [hm(h, min), null] : null;
  }],
];

/** "#se" -> Software Engineering (acronym), "#soft" (prefix), "#engineering" (word). Unknown tags are left alone. */
function matchProject(s: string, projects: ProjectRef[], taken: Hit[]) {
  const m = firstMatch(/#([^\s#]+)/, s, taken);
  if (m) {
    const tag = m[1];
    const scored = projects
      .map((p) => {
        const name = normalize(p.name);
        const words = name.split(/\s+/).filter(Boolean);
        const acronym = words.map((w) => w[0]).join("");
        const compact = name.replace(/\s+/g, "");
        const code = normalize(p.code ?? "");
        const score =
          code && code === tag ? 5 : compact === tag ? 4 : acronym === tag ? 3 : compact.startsWith(tag) ? 2 : words.some((w) => w.startsWith(tag)) ? 1 : 0;
        return { p, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (scored.length) return { start: m.index, end: m.index + m[0].length, id: scored[0].p.id, strip: true };
  }
  // a subject code written as a word ("ส่งงาน SE101"): suggest it, keep the words in the title
  for (const p of projects) {
    const code = normalize(p.code ?? "");
    if (code.length < 2) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u");
    const hit = re.exec(s);
    if (hit && !taken.some((t) => hit.index < t.end && hit.index + code.length > t.start))
      return { start: hit.index, end: hit.index + code.length, id: p.id, strip: false };
  }
  // a project's full name written in the text: suggest it, but keep the words in the title
  for (const p of [...projects].sort((a, b) => b.name.length - a.name.length)) {
    const name = normalize(p.name).trim();
    if (name.length < 3) continue;
    const i = s.indexOf(name);
    if (i >= 0 && !taken.some((t) => i < t.end && i + name.length > t.start))
      return { start: i, end: i + name.length, id: p.id, strip: false };
  }
  return null;
}

/* ---------------- public ---------------- */

export function parseCapture(input: string, opts: ParseOptions = {}): ParsedCapture {
  const now = opts.now ?? new Date();
  const skip = new Set(opts.skip ?? []);
  const s = normalize(input);
  const taken: Hit[] = [];
  const chips: Chip[] = [];
  let date: string | null = null;
  let startTime: string | null = null;
  let endTime: string | null = null;
  let projectId: string | null = null;
  let priority: ParsedCapture["priority"] = 0;

  // times first: "14:30" must not be read as a date, and "บ่าย 2" not as a bare number
  if (!skip.has("time")) {
    for (const [re, build] of TIME_RULES) {
      const m = firstMatch(re, s, taken);
      const t = m && build(m);
      if (!m || !t) continue;
      const hit = { start: m.index, end: m.index + m[0].length };
      taken.push(hit);
      [startTime, endTime] = t;
      chips.push({ kind: "time", ...hit, text: input.slice(hit.start, hit.end), strip: true });
      break;
    }
  }
  if (!skip.has("date")) {
    for (const [re, build] of DATE_RULES) {
      const m = firstMatch(re, s, taken);
      const d = m && build(m, now);
      if (!m || !d) continue;
      const hit = { start: m.index, end: m.index + m[0].length };
      taken.push(hit);
      date = toDateStr(d);
      chips.push({ kind: "date", ...hit, text: input.slice(hit.start, hit.end), strip: true });
      break;
    }
  }
  if (!skip.has("project") && opts.projects?.length) {
    const p = matchProject(s, opts.projects, taken);
    if (p) {
      taken.push(p);
      projectId = p.id;
      chips.push({ kind: "project", start: p.start, end: p.end, text: input.slice(p.start, p.end), strip: p.strip });
    }
  }

  if (!skip.has("priority")) {
    const m = firstMatch(/(?<![\w!])!([1-4])(?![\w])/, s, taken);
    if (m) {
      const hit = { start: m.index, end: m.index + m[0].length };
      taken.push(hit);
      priority = Number(m[1]) as ParsedCapture["priority"];
      chips.push({ kind: "priority", ...hit, text: input.slice(hit.start, hit.end), strip: true });
    }
  }

  // a time on its own means today; flagged so the UI says so instead of guessing silently
  const dateInferred = Boolean(startTime && !date);
  if (dateInferred) date = toDateStr(now);

  let title = "";
  let cursor = 0;
  for (const c of chips.filter((c) => c.strip).sort((a, b) => a.start - b.start)) {
    title += input.slice(cursor, c.start) + " ";
    cursor = c.end;
  }
  title += input.slice(cursor);
  title = title
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, "")
    .trim();

  return { title, date, startTime, endTime, projectId, priority, dateInferred, chips: chips.sort((a, b) => a.start - b.start) };
}
