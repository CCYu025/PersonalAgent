export function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function groupSchedulesByDate(schedules, today = todayStr()) {
  const groups = { overdue: [], today: [], upcoming: [] };
  for (const s of schedules) {
    if (s.date < today) groups.overdue.push(s);
    else if (s.date === today) groups.today.push(s);
    else groups.upcoming.push(s);
  }
  return groups;
}
