import { useState, useEffect } from "react";
import { getProjects, createProject } from "../api";

export default function ProjectCombobox({ projectId, projectName, onSelect }) {
  const [expanded, setExpanded] = useState(false);
  const [projects, setProjects] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!expanded || loaded) return;
    getProjects()
      .then((data) => setProjects(data))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [expanded, loaded]);

  function collapse() {
    setExpanded(false);
    setQuery("");
  }

  if (!expanded) {
    return (
      <button type="button" className="project-toggle-btn" onClick={() => setExpanded(true)}>
        {projectId ? `專案：${projectName}` : "＋ 設定專案類別"}
      </button>
    );
  }

  const trimmed = query.trim();
  const filtered = trimmed
    ? projects.filter((p) => p.name.toLowerCase().includes(trimmed.toLowerCase()))
    : projects;
  const exactMatch = projects.some((p) => p.name === trimmed);
  const showCreate = trimmed.length > 0 && !exactMatch;

  function handleSelect(p) {
    onSelect(p.id, p.name);
    collapse();
  }

  function handleClear() {
    onSelect(null, null);
    collapse();
  }

  async function handleCreate() {
    if (!trimmed) return;
    try {
      const result = await createProject(trimmed);
      onSelect(result.id, result.name);
      collapse();
    } catch {
      // 建立失敗保持展開，讓使用者可以重試
    }
  }

  return (
    <div className="project-combobox">
      <input
        className="project-search-input"
        type="text"
        placeholder="搜尋或輸入新專案名稱"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      <div className="project-options">
        {projectId && (
          <button type="button" className="project-option project-option-clear" onClick={handleClear}>
            不設定專案
          </button>
        )}
        {filtered.map((p) => (
          <button type="button" key={p.id} className="project-option" onClick={() => handleSelect(p)}>
            {p.name}
          </button>
        ))}
        {showCreate && (
          <button type="button" className="project-option project-option-create" onClick={handleCreate}>
            建立「{trimmed}」
          </button>
        )}
      </div>
      <button type="button" className="cancel-btn" onClick={collapse}>
        收合
      </button>
    </div>
  );
}
