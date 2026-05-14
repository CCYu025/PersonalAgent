import { useEffect, useRef } from "react";

export default function InfoBox({ children }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [children]);

  return (
    <div className="info-box" ref={ref}>
      {children}
    </div>
  );
}
