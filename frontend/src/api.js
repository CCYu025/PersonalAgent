const BASE = "http://localhost:8001/api";

export async function getSchedules() {
  const res = await fetch(`${BASE}/schedules`);
  if (!res.ok) throw new Error("Failed to fetch schedules");
  return res.json();
}

export async function createSchedule(date, description, category, projectId = null) {
  const res = await fetch(`${BASE}/schedules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, description, category, project_id: projectId }),
  });
  if (!res.ok) throw new Error("Failed to create schedule");
  return res.json();
}

export async function commitSchedule(id) {
  const res = await fetch(`${BASE}/schedules/${id}/commit`, { method: "PATCH" });
  if (!res.ok) throw new Error("Failed to commit schedule");
  return res.json();
}

export async function deleteSchedule(id) {
  const res = await fetch(`${BASE}/schedules/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) throw new Error("Failed to delete schedule");
}

export async function updateSchedule(id, date, description) {
  const res = await fetch(`${BASE}/schedules/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, description }),
  });
  if (!res.ok) throw new Error("Failed to update schedule");
  return res.json();
}

export async function confirmReport(taskIds, descriptions, scheduleIds = []) {
  const res = await fetch(`${BASE}/report/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task_ids: taskIds, descriptions, schedule_ids: scheduleIds }),
  });
  if (!res.ok) throw new Error("Failed to confirm report");
  return res.json();
}

export async function commitTask(id) {
  const res = await fetch(`${BASE}/tasks/${id}/commit`, { method: "PATCH" });
  if (!res.ok) throw new Error("Failed to commit task");
  return res.json();
}

export async function deleteTask(id) {
  const res = await fetch(`${BASE}/tasks/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) throw new Error("Failed to delete task");
}

export async function completeSchedule(id) {
  const res = await fetch(`${BASE}/schedules/${id}/complete`, { method: "PATCH" });
  if (!res.ok) throw new Error("Failed to complete schedule");
  return res.json();
}

export async function undoCompleteSchedule(id) {
  const res = await fetch(`${BASE}/schedules/${id}/complete-undo`, { method: "PATCH" });
  if (!res.ok) throw new Error("Failed to undo schedule completion");
  return res.json();
}

export async function commitCompleteSchedule(id) {
  const res = await fetch(`${BASE}/schedules/${id}/complete-commit`, { method: "PATCH" });
  if (!res.ok) throw new Error("Failed to commit schedule completion");
  return res.json();
}

export async function getProjects() {
  const res = await fetch(`${BASE}/projects`);
  if (!res.ok) throw new Error("Failed to fetch projects");
  return res.json();
}

export async function createProject(name) {
  const res = await fetch(`${BASE}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error("Failed to create project");
  return res.json();
}

export async function getSettings() {
  const res = await fetch(`${BASE}/settings`);
  if (!res.ok) throw new Error("Failed to fetch settings");
  return res.json();
}

export async function updateSettings(profile) {
  const res = await fetch(`${BASE}/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile }),
  });
  if (!res.ok) throw new Error("Failed to update settings");
  return res.json();
}

export function streamReport(onChunk, onDone, onError, onColdStart, onScheduleTask, onCompletedTask) {
  const eventSource = new EventSource(`${BASE}/report`);
  let terminated = false;

  eventSource.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.type === "cold_start") {
      terminated = true;
      onColdStart?.();
      eventSource.close();
    } else if (data.type === "completed_task") {
      onCompletedTask?.(data.description);
    } else if (data.type === "schedule_task") {
      onScheduleTask?.(data.schedule_id, data.description);
    } else if (data.type === "chunk") {
      onChunk(data.text);
    } else if (data.type === "done") {
      terminated = true;
      onDone();
      eventSource.close();
    } else if (data.type === "error") {
      terminated = true;
      onError(data.error_type, data.message);
      eventSource.close();
    }
  };

  eventSource.onerror = () => {
    if (terminated) return;
    onError("network", "無法連線，請確認網路狀態");
    eventSource.close();
  };

  return () => eventSource.close();
}
