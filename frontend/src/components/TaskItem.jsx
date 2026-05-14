export default function TaskItem({ task, checked, onChange }) {
  return (
    <label className="task-item">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(task.id, e.target.checked)}
      />
      <span className={checked ? "task-desc checked" : "task-desc"}>
        {task.description}
      </span>
      {task.scheduleId != null && <span className="schedule-badge">排程</span>}
    </label>
  );
}
