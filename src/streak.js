// Study streaks, from the days something was finished on. Days are written "2026-12-27", in the reader's own time.
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const step = (day, by) => { const [y, m, d] = day.split("-").map(Number); return dayOf(new Date(y, m - 1, d + by)); };
export const REST = 7; // one missed day in any 7 doesn't end a streak

// { now, best, today, runs, rest }: the streak now, the longest, whether today counts already, the length of every run, and the missed days that were forgiven.
export function streakOf(days, today = dayOf()) {
  const had = new Set([...days].filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && d <= today)), rest = new Set(), runs = [];
  if (!had.size) return { now: 0, best: 0, today: false, runs, rest };
  let run = 0, since = REST; // since: days since the last forgiven one
  for (let d = [...had].sort()[0]; d <= today; d = step(d, 1)) {
    since++;
    if (had.has(d)) run++;
    else if (d === today) break; // today isn't over
    else if (run && since >= REST && (had.has(step(d, 1)) || step(d, 1) === today)) { rest.add(d); since = 0; }
    else { if (run) runs.push(run); run = 0; since = REST; }
  }
  if (run) runs.push(run);
  return { now: run, best: Math.max(...runs, 0), today: had.has(today), runs, rest };
}
// The last weeks as columns of seven days, Monday first; the days after today are left out.
export function calendar(days, weeks, today = dayOf()) {
  const had = new Set(days), [y, m, d] = today.split("-").map(Number), monday = step(today, -((new Date(y, m - 1, d).getDay() + 6) % 7));
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => step(monday, (w - weeks + 1) * 7 + i)).filter(x => x <= today).map(day => ({ day, on: had.has(day) })));
}
