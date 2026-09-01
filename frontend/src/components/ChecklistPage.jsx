import { useState, useEffect, useCallback } from "react";
import { getSchedules, getProjects } from "../api";
import { groupSchedulesByDate } from "../utils/date";
import ChecklistItem from "./ChecklistItem";
import CategoryChips from "./CategoryChips";

const SECTION_LABELS = { overdue: "已過期", today: "今天", upcoming: "未來" };
const SECTION_ORDER = ["overdue", "today", "upcoming"];

export default function ChecklistPage() {
  const [schedules, setSchedules] = useState([]);
  const [projectsById, setProjectsById] = useState({});
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getSchedules(), getProjects()])
      .then(([scheduleData, projectData]) => {
        setSchedules(scheduleData);
        setProjectsById(Object.fromEntries(projectData.map((p) => [p.id, p.name])));
      })
      .catch(() => setError("載入清單失敗。"))
      .finally(() => setLoading(false));
  }, []);

  const handleItemCompleted = useCallback((id) => {
    setSchedules((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const visible = categoryFilter
    ? schedules.filter((s) => s.category === categoryFilter)
    : schedules;
  const groups = groupSchedulesByDate(visible);

  return (
    <div className="section checklist-page">
      <div className="section-divider">清單</div>
      <CategoryChips selected={categoryFilter} onSelect={setCategoryFilter} />
      {loading && <p className="loading-hint">載入中...</p>}
      {error && (
        <div className="error-section">
          <p>⚠ {error}</p>
        </div>
      )}
      {!loading && !error && visible.length === 0 && (
        <p className="empty-hint">目前沒有待辦事項。</p>
      )}
      {!loading &&
        !error &&
        SECTION_ORDER.map(
          (key) =>
            groups[key].length > 0 && (
              <div key={key} className="checklist-section">
                <div className="checklist-section-title">{SECTION_LABELS[key]}</div>
                {groups[key].map((s) => (
                  <ChecklistItem
                    key={s.id}
                    schedule={s}
                    projectName={s.project_id ? projectsById[s.project_id] : null}
                    onCompleted={handleItemCompleted}
                  />
                ))}
              </div>
            )
        )}
    </div>
  );
}
