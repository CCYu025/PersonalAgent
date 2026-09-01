import { useState } from "react";
import { format } from "date-fns";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";

export default function ScheduleItem({ schedule, onDelete, onEdit }) {
  const [isEditing, setIsEditing] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [description, setDescription] = useState("");
  const [showPicker, setShowPicker] = useState(false);

  function startEdit() {
    setSelectedDate(new Date(schedule.date + "T00:00:00"));
    setDescription(schedule.description);
    setShowPicker(false);
    setIsEditing(true);
  }

  function cancelEdit() {
    setIsEditing(false);
    setShowPicker(false);
  }

  function handleConfirm() {
    if (!selectedDate || !description.trim()) return;
    onEdit(schedule.id, format(selectedDate, "yyyy-MM-dd"), description.trim());
    setIsEditing(false);
    setShowPicker(false);
  }

  const canConfirm = selectedDate && description.trim().length > 0;
  const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";

  if (isEditing) {
    return (
      <div className="schedule-item schedule-item--editing">
        <div className="form-row">
          <button className="date-btn" onClick={() => setShowPicker((v) => !v)}>
            {dateStr || "選擇日期"}
          </button>
          <input
            className="desc-input"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleConfirm()}
            autoFocus
          />
        </div>
        {showPicker && (
          <div className="date-picker-popover">
            <DayPicker
              mode="single"
              selected={selectedDate}
              onSelect={(d) => { setSelectedDate(d); setShowPicker(false); }}
            />
          </div>
        )}
        <div className="form-actions">
          <button className="cancel-btn" onClick={cancelEdit}>取消</button>
          <button
            className={canConfirm ? "confirm-btn" : "confirm-btn disabled"}
            disabled={!canConfirm}
            onClick={handleConfirm}
          >
            確認修改
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="schedule-item">
      <span className="schedule-date">{schedule.date}</span>
      <span className="schedule-desc">{schedule.description}</span>
      <button className="edit-btn" onClick={startEdit}>修改</button>
      <button className="delete-btn" onClick={() => onDelete(schedule.id)}>刪除</button>
    </div>
  );
}
