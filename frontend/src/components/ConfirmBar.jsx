import { useEffect, useState, useRef } from "react";

export default function ConfirmBar({ disabled, onConfirm, undoItems, onUndo, onExpire }) {
  const [countdown, setCountdown] = useState(null);
  const countRef = useRef(5);

  useEffect(() => {
    if (!undoItems || undoItems.length === 0) {
      setCountdown(null);
      return;
    }
    countRef.current = 5;
    setCountdown(5);
    const interval = setInterval(() => {
      countRef.current -= 1;
      if (countRef.current <= 0) {
        clearInterval(interval);
        setCountdown(null);
        onExpire?.();
      } else {
        setCountdown(countRef.current);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [undoItems]);

  if (countdown !== null) {
    return (
      <div className="confirm-bar undo-bar">
        <span>已儲存（{countdown}s）</span>
        <button
          className="undo-btn"
          onClick={() => {
            setCountdown(null);
            onUndo();
          }}
        >
          撤銷
        </button>
      </div>
    );
  }

  return (
    <div className="confirm-bar">
      <button
        className={disabled ? "confirm-btn disabled" : "confirm-btn"}
        disabled={disabled}
        onClick={onConfirm}
      >
        確認
      </button>
    </div>
  );
}
