import { useState, useEffect, useRef } from "react";
import InfoBox from "./components/InfoBox";
import TaskItem from "./components/TaskItem";
import ScheduleItem from "./components/ScheduleItem";
import AddScheduleForm from "./components/AddScheduleForm";
import ConfirmBar from "./components/ConfirmBar";
import SettingsPanel from "./components/SettingsPanel";
import ChecklistPage from "./components/ChecklistPage";
import {
  streamReport,
  confirmReport,
  commitTask,
  deleteTask,
  getSchedules,
  createSchedule,
  commitSchedule,
  deleteSchedule,
  updateSchedule,
} from "./api";
import "./App.css";

const VIEWS = { NONE: "none", REPORT: "report", CHECKLIST: "checklist", SCHEDULE: "schedule", SETTINGS: "settings" };

export default function App() {
  const [view, setView] = useState(VIEWS.NONE);
  const [sections, setSections] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [checkedIds, setCheckedIds] = useState(new Set());
  const [schedules, setSchedules] = useState([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [undoItems, setUndoItems] = useState(null);
  const [reportSummary, setReportSummary] = useState("");
  const [completedTasks, setCompletedTasks] = useState([]);
  const undoTimerRef = useRef(null);
  const reportCleanupRef = useRef(null);

  // 頂層 commit timer：不依賴任何 view，view 切換也不中斷
  useEffect(() => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    if (!undoItems || undoItems.length === 0) return;
    undoTimerRef.current = setTimeout(() => {
      undoTimerRef.current = null;
      undoItems.forEach((item) => item.commit().catch(() => {}));
      setUndoItems(null);
    }, 5000);
    return () => {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    };
  }, [undoItems]);

  function flushPendingCommits() {
    if (!undoTimerRef.current) return; // timer 已自然到期，不重複 commit
    clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    if (undoItems) {
      undoItems.forEach((item) => item.commit().catch(() => {}));
      setUndoItems(null);
    }
  }

  function addSection(content) {
    setSections((prev) => [...prev, content]);
  }

  function handleReport() {
    // Close any existing report stream before opening a new one
    if (reportCleanupRef.current) {
      reportCleanupRef.current();
      reportCleanupRef.current = null;
    }
    flushPendingCommits();
    setView(VIEWS.REPORT);
    setLoading(true);
    setTasks([]);
    setCheckedIds(new Set());
    setUndoItems(null);

    const timestamp = new Date().toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" });
    const dateStr = new Date().toLocaleDateString("zh-TW", { month: "numeric", day: "numeric", weekday: "short" });
    setReportSummary("");
    setCompletedTasks([]);
    let buffer = "";

    // Use a ref so callbacks always see the latest tasks without stale closure
    const scheduledTasksRef = { current: [] };

    reportCleanupRef.current = streamReport(
      (chunk) => {
        if (buffer.includes("\n")) return;
        buffer += chunk;
        const nl = buffer.indexOf("\n");
        const firstLine = (nl === -1 ? buffer : buffer.slice(0, nl)).trim();
        if (firstLine) setReportSummary(firstLine);
      },
      () => {
        reportCleanupRef.current = null;
        setLoading(false);
        addSection({ type: "report_header", timestamp, dateStr });
      },
      (errorType) => {
        reportCleanupRef.current = null;
        setLoading(false);
        const msg =
          errorType === "timeout" ? "生成超時，請稍後重試。" :
          errorType === "network" ? "無法連線，請確認網路狀態。" :
          "API 發生錯誤，請稍後重試。";
        addSection({ type: "error", message: msg });
        setView(VIEWS.NONE);
      },
      () => {
        reportCleanupRef.current = null;
        setLoading(false);
        addSection({ type: "cold_start" });
        setView(VIEWS.SETTINGS);
      },
      (scheduleId, description) => {
        // Schedule tasks arrive verbatim from DB with exact ID
        const task = { id: Date.now() + scheduleId, description, scheduleId };
        scheduledTasksRef.current = [...scheduledTasksRef.current, task];
        setTasks([...scheduledTasksRef.current]);
      },
      (description) => {
        setCompletedTasks((prev) => [...prev, description]);
      }
    );
  }

  async function handleReportConfirm() {
    const ids = [...checkedIds];
    const confirmedTasks = tasks.filter((t) => ids.includes(t.id));
    const descs = confirmedTasks.map((t) => t.description);
    const scheduleIds = confirmedTasks.map((t) => t.scheduleId ?? null);
    if (ids.length === 0) return;
    try {
      const result = await confirmReport(ids, descs, scheduleIds);
      const timestamp = new Date().toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" });
      addSection({
        type: "report_confirm",
        timestamp,
        completed: descs,
        remaining: result.remaining,
        feedback: result.feedback,
      });
      setUndoItems(
        ids.map((id) => ({ commit: () => commitTask(id), undo: () => deleteTask(id) }))
      );
      setCheckedIds(new Set());
      setTasks((prev) => prev.filter((t) => !ids.includes(t.id)));
    } catch {
      addSection({ type: "error", message: "儲存失敗，請重試。" });
    }
  }

  function handleUndoReport() {
    undoItems?.forEach((item) => item.undo());
    setUndoItems(null);
  }

  function handleChecklist() {
    flushPendingCommits();
    setView(VIEWS.CHECKLIST);
  }

  async function handleSchedule() {
    flushPendingCommits();
    setView(VIEWS.SCHEDULE);
    setShowAddForm(false);
    setUndoItems(null);
    try {
      const data = await getSchedules();
      setSchedules(data);
      addSection({ type: "schedule_header" });
    } catch {
      addSection({ type: "error", message: "載入排程失敗。" });
    }
  }

  async function handleAddSchedule(date, description, category, projectId) {
    try {
      const result = await createSchedule(date, description, category, projectId);
      setSchedules((prev) => [
        ...prev,
        { id: result.id, date, description, status: "active", category, project_id: projectId },
      ]);
      setShowAddForm(false);
      addSection({ type: "schedule_add", date, description, sameDayCount: result.same_day_count });
      setUndoItems([{ commit: () => commitSchedule(result.id), undo: () => deleteSchedule(result.id) }]);
    } catch {
      addSection({ type: "error", message: "新增排程失敗，請重試。" });
    }
  }

  async function handleDeleteSchedule(id) {
    try {
      await deleteSchedule(id);
      setSchedules((prev) => prev.filter((s) => s.id !== id));
    } catch {
      addSection({ type: "error", message: "刪除排程失敗。" });
    }
  }

  async function handleEditSchedule(id, date, description) {
    try {
      await updateSchedule(id, date, description);
      setSchedules((prev) =>
        prev.map((s) => (s.id === id ? { ...s, date, description } : s))
      );
    } catch {
      addSection({ type: "error", message: "修改排程失敗，請重試。" });
    }
  }

  function handleUndoSchedule() {
    undoItems?.forEach((item) => item.undo());
    setUndoItems(null);
    setSchedules((prev) => prev.slice(0, -1));
  }

  function toggleCheck(id, checked) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      checked ? next.add(id) : next.delete(id);
      return next;
    });
  }

  function renderSections() {
    return sections.map((sec, i) => {
      if (sec.type === "cold_start") return (
        <div key={i} className="section">
          <div className="section-divider">歡迎使用 PersonalAgent</div>
          <p>請先點擊右上角 ⚙ 填入你的基本資料，讓助理能更準確地協助你規劃工作。</p>
        </div>
      );
      if (sec.type === "error") return (
        <div key={i} className="section error-section">
          <p>⚠ {sec.message}</p>
        </div>
      );
      if (sec.type === "report_header") return (
        <div key={i} className="section">
          <div className="section-divider">匯報 {sec.dateStr} {sec.timestamp}</div>
        </div>
      );
      if (sec.type === "report_confirm") return (
        <div key={i} className="section">
          <div className="section-divider">匯報更新 {sec.timestamp}</div>
          <p>已完成 {sec.completed.length} 項工作：</p>
          {sec.completed.map((d, j) => <p key={j} className="done-item">✓ {d}</p>)}
          {sec.remaining.length > 0 && (
            <>
              <p>今日剩餘 {sec.remaining.length} 項：</p>
              {sec.remaining.map((d, j) => <p key={j} className="pending-item">○ {d}</p>)}
            </>
          )}
          {sec.feedback && <p className="ai-feedback">Claude：{sec.feedback}</p>}
        </div>
      );
      if (sec.type === "schedule_header") return (
        <div key={i} className="section">
          <div className="section-divider">排程</div>
        </div>
      );
      if (sec.type === "schedule_add") return (
        <div key={i} className="section">
          <div className="section-divider">排程新增</div>
          <p>📅 {sec.date}　{sec.description}</p>
          {sec.sameDayCount > 0 && (
            <p className="ai-feedback">注意：同日已有 {sec.sameDayCount} 項排程，請留意時間安排。</p>
          )}
        </div>
      );
      return null;
    });
  }

  return (
    <div className="app">
      <div className="toolbar">
        <button className="tool-btn" onClick={handleReport} disabled={loading}>匯報</button>
        <button className="tool-btn" onClick={handleChecklist} disabled={loading}>清單</button>
        <button className="tool-btn" onClick={handleSchedule} disabled={loading}>排程</button>
        <button className="tool-btn settings-btn" onClick={() => { flushPendingCommits(); setView(VIEWS.SETTINGS); setUndoItems(null); }} disabled={loading} title="設定">⚙</button>
      </div>

      <InfoBox>
        {renderSections()}

        {(loading || (!loading && view === VIEWS.REPORT && (tasks.length > 0 || reportSummary || completedTasks.length > 0))) && (
          <div className="section">
            {completedTasks.length > 0 && (
              <div className="completed-section">
                {completedTasks.map((desc, i) => (
                  <p key={desc} className="completed-report-item">✓ {desc}</p>
                ))}
              </div>
            )}
            {reportSummary && <p className="ai-feedback">{reportSummary}</p>}
            {loading && tasks.length === 0 && <p className="loading-hint">生成中...</p>}
            {tasks.map((t) => (
              <TaskItem key={t.id} task={t} checked={checkedIds.has(t.id)} onChange={toggleCheck} />
            ))}
            {!loading && (
              <ConfirmBar
                disabled={checkedIds.size === 0}
                onConfirm={handleReportConfirm}
                undoItems={undoItems}
                onUndo={handleUndoReport}
                onExpire={() => setUndoItems(null)}
              />
            )}
          </div>
        )}

        {view === VIEWS.CHECKLIST && <ChecklistPage />}

        {view === VIEWS.SCHEDULE && (
          <div className="section">
            {schedules.length === 0 && !showAddForm && <p className="empty-hint">目前沒有排程。</p>}
            {schedules.map((s) => (
              <ScheduleItem key={s.id} schedule={s} onDelete={handleDeleteSchedule} onEdit={handleEditSchedule} />
            ))}
            {showAddForm ? (
              <AddScheduleForm onAdd={handleAddSchedule} onCancel={() => setShowAddForm(false)} />
            ) : (
              <button className="add-schedule-btn" onClick={() => setShowAddForm(true)}>＋ 新增排程</button>
            )}
            {undoItems && (
              <ConfirmBar disabled={false} onConfirm={() => {}} undoItems={undoItems} onUndo={handleUndoSchedule} />
            )}
          </div>
        )}

        {view === VIEWS.SETTINGS && <SettingsPanel onSaved={() => {}} />}
      </InfoBox>
    </div>
  );
}
