import { useState } from "react";
import { format } from "date-fns";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";
import { CATEGORIES } from "../constants";
import ProjectCombobox from "./ProjectCombobox";

export default function AddScheduleForm({ onAdd, onCancel }) {
  const [selectedDate, setSelectedDate] = useState(null);
  const [description, setDescription] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [category, setCategory] = useState("");
  const [projectId, setProjectId] = useState(null);
  const [projectName, setProjectName] = useState(null);
  const [categoryError, setCategoryError] = useState("");

  const canConfirm = selectedDate && description.trim().length > 0;
  const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";

  function handleConfirm() {
    if (!canConfirm) return;
    if (!category) {
      setCategoryError("請選擇基本類別");
      return;
    }
    setCategoryError("");
    onAdd(dateStr, description.trim(), category, projectId);
  }

  return (
    <div className="add-schedule-form">
      <div className="form-row">
        <button
          className="date-btn"
          onClick={() => setShowPicker((v) => !v)}
        >
          {dateStr || "選擇日期"}
        </button>
        <input
          className="desc-input"
          type="text"
          placeholder="工作事項描述"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleConfirm()}
        />
      </div>

      {showPicker && (
        <div className="date-picker-popover">
          <DayPicker
            mode="single"
            selected={selectedDate}
            onSelect={(d) => {
              setSelectedDate(d);
              setShowPicker(false);
            }}
          />
        </div>
      )}

      <div className="form-row">
        <select
          className="category-select"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            if (e.target.value) setCategoryError("");
          }}
        >
          <option value="">選擇基本類別</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      {categoryError && <p className="category-error">{categoryError}</p>}

      <ProjectCombobox
        projectId={projectId}
        projectName={projectName}
        onSelect={(id, name) => {
          setProjectId(id);
          setProjectName(name);
        }}
      />

      <div className="form-actions">
        <button className="cancel-btn" onClick={onCancel}>
          取消
        </button>
        <button
          className={canConfirm ? "confirm-btn" : "confirm-btn disabled"}
          disabled={!canConfirm}
          onClick={handleConfirm}
        >
          確認新增
        </button>
      </div>
    </div>
  );
}
