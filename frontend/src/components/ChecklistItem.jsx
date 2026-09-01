import { useState, useEffect, useRef } from "react";
import { completeSchedule, undoCompleteSchedule, commitCompleteSchedule } from "../api";

export default function ChecklistItem({ schedule, projectName, onCompleted }) {
  const [phase, setPhase] = useState("active"); // active | pending
  const [countdown, setCountdown] = useState(5);
  const countRef = useRef(5);
  const phaseRef = useRef(phase);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // 逐項獨立倒數：跟 App.jsx 的全域 undoTimerRef 是不同機制，但精神一致
  useEffect(() => {
    if (phase !== "pending") return;
    const interval = setInterval(() => {
      countRef.current -= 1;
      if (countRef.current <= 0) {
        clearInterval(interval);
        phaseRef.current = "committed"; // 避免下方 unmount cleanup 重複呼叫 commit
        commitCompleteSchedule(schedule.id).catch(() => {});
        onCompleted?.(schedule.id);
      } else {
        setCountdown(countRef.current);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [phase, schedule.id, onCompleted]);

  // 元件被卸載時（例如切換分頁）若仍在倒數中，立即 commit，不留下孤兒 pending_complete
  useEffect(() => {
    return () => {
      if (phaseRef.current === "pending") {
        commitCompleteSchedule(schedule.id).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCheck() {
    try {
      await completeSchedule(schedule.id);
    } catch {
      return;
    }
    countRef.current = 5;
    setCountdown(5);
    setPhase("pending");
  }

  async function handleUndo() {
    setPhase("active");
    try {
      await undoCompleteSchedule(schedule.id);
    } catch {
      // ignore
    }
  }

  return (
    <div className="checklist-item">
      <label className="checklist-item-main">
        <input
          type="checkbox"
          checked={phase === "pending"}
          disabled={phase === "pending"}
          onChange={handleCheck}
        />
        <span className={phase === "pending" ? "checklist-desc checked" : "checklist-desc"}>
          {schedule.description}
        </span>
        <span className={`category-tag category-${schedule.category}`}>{schedule.category}</span>
        {projectName && <span className="project-tag">{projectName}</span>}
      </label>
      {phase === "pending" && (
        <span className="checklist-undo">
          已完成（{countdown}s）
          <button className="undo-btn" onClick={handleUndo}>撤銷</button>
        </span>
      )}
    </div>
  );
}
