export default function ScheduleItem({ schedule, onDelete }) {
  return (
    <div className="schedule-item">
      <span className="schedule-date">{schedule.date}</span>
      <span className="schedule-desc">{schedule.description}</span>
      <button
        className="delete-btn"
        onClick={() => onDelete(schedule.id)}
        title="刪除"
      >
        ×
      </button>
    </div>
  );
}
