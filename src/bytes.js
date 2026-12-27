// Bytes: what finishing things earns. They're counted from the progress itself and never stored, so they can't be wrong or lost.
const PART = { step: 8, session: 16, practice: 16, test: 32, project: 64 }, UNIT = 128, STAGE = 512, ROADMAP = 4096, WEEK = 256;

export function bytesOf(units) {
  let sum = 0; const stages = new Map(), full = u => u.parts.every(p => p.ok);
  for (const u of units) {
    for (const p of u.parts) if (p.ok) sum += PART[p.kind] || 8;
    if (full(u)) sum += UNIT;
    stages.set(u.topic, (stages.get(u.topic) ?? true) && full(u));
  }
  for (const done of stages.values()) if (done) sum += STAGE;
  return units.length && units.every(full) ? sum + ROADMAP : sum;
}
// Every full 7 days of a streak, the finished ones included.
export const streakBytes = runs => runs.reduce((n, r) => n + Math.floor(r / 7) * WEEK, 0);
export const REWARDS = [["A lesson", PART.step], ["A session or a practice set", PART.session], ["A test you pass", PART.test], ["A part of a project", PART.project], ["A whole day or week", UNIT], ["7 days in a row", WEEK], ["A whole stage", STAGE], ["A whole roadmap", ROADMAP]];
export const size = n => n < 1024 ? `${n} Bytes` : `${(n / 1024).toFixed(n < 10240 ? 1 : 0).replace(/\.0$/, "")} KB`;
