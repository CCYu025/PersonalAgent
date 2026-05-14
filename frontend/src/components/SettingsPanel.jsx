import { useState, useEffect } from "react";
import { getSettings, updateSettings } from "../api";

export default function SettingsPanel({ onSaved }) {
  const [profile, setProfile] = useState("");
  const [original, setOriginal] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getSettings()
      .then((data) => {
        setProfile(data.profile ?? "");
        setOriginal(data.profile ?? "");
      })
      .catch(() => setMessage("載入設定失敗"));
  }, []);

  async function handleSave() {
    setSaving(true);
    setMessage("");
    try {
      const result = await updateSettings(profile);
      setOriginal(profile);
      const changed = profile.trim() !== original.trim();
      if (changed && result.memory_review) {
        const r = result.memory_review;
        setMessage(`設定已儲存。記憶審查：保留 ${r.kept} 條 / 更新 ${r.updated} 條 / 移除 ${r.removed} 條`);
      } else {
        setMessage("設定已儲存。");
      }
      onSaved?.();
    } catch {
      setMessage("儲存失敗，請重試。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="settings-panel">
      <div className="section-divider">⚙ 個人設定</div>
      <p className="settings-hint">請填入你的基本資料或工作背景，讓助理更了解你。</p>
      <textarea
        className="profile-textarea"
        value={profile}
        onChange={(e) => setProfile(e.target.value)}
        placeholder="例如：我是軟體工程師，目前專注於 AI 工具開發..."
        rows={8}
      />
      <div className="form-actions">
        <button
          className="confirm-btn"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? "儲存中..." : "儲存設定"}
        </button>
      </div>
      {message && <p className="settings-message">{message}</p>}
    </div>
  );
}
