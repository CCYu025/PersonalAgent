# CLAUDE.md 動態 HTML 編輯器產生器

讀取當前專案的 `CLAUDE.md`，**動態**解析所有區塊，依內容類型自動決定表單控制元件，生成視覺化 HTML 編輯器（`claude-editor.html`）。

不依賴固定的區塊名稱——CLAUDE.md 新增或移除任何 section 都會自動反映。

---

## Step 1：讀取 CLAUDE.md

用 Read 工具讀取當前工作目錄的 `CLAUDE.md`，取得完整原始文字。

---

## Step 2：動態解析所有 Section

將 CLAUDE.md 按 `## ` 二級標題切割成多個 section，每個 section 包含：
- `title`：標題文字
- `type`：依內容自動判斷（見下方規則）
- `data`：解析後的結構化資料

### 內容類型判斷規則（按優先順序）

| type | 觸發條件 | data 格式 |
|---|---|---|
| `table` | 內容含 `\|...\|...\|` 的表格 | `{ headers: string[], rows: string[][] }` |
| `bullet-kv` | 所有 bullet 項目符合 `- **key**：value` | `{ items: [{key, val}] }` |
| `bullet` | 其他 bullet 清單（`- ` 或 `* ` 開頭） | `{ items: string[] }` |
| `steps` | 有序清單（`1. 2. 3.` 開頭） | `{ items: string[] }` |
| `code` | 只含 fenced code block（\`\`\`...\`\`\`），無其他文字 | `{ lang: string, code: string }` |
| `mixed` | 含 fenced code block 且有其他文字 | `{ raw: string }` — 整區原文 |
| `text` | 其餘（純文字段落） | `{ raw: string }` |

一個 section 可能包含多個子區塊（例如一段文字 + 一個表格），遇到這種情況拆為多個 section 物件，title 相同，加上 `_part` 後綴標記。

---

## Step 3：生成 HTML

依 Step 2 的解析結果，動態生成 HTML。

### 整體頁面結構

```
toolbar（專案名稱 + 切換表單按鈕 + 💾 存回 CLAUDE.md）
├── form-panel（左側，依 section 順序逐一生成 card）
└── preview-panel（右側，即時渲染）
```

### 每個 section 的 card 樣式

| type | 生成的控制元件 |
|---|---|
| `table` | 可編輯表格：每列每格為 `<input>`，可新增列、刪除列 |
| `bullet-kv` | 每條為一個 `.inv-item`：key 用 `<input>`（強調色），val 用 `<textarea>`；可新增 / 刪除條目 |
| `bullet` | 每條為一行 `<input>`；可新增 / 刪除 |
| `steps` | 每條帶序號，`<input>` 或 `<textarea>`（超過 60 字用 textarea）；可新增 |
| `code` | 整塊用 `<textarea class="code">`（monospace），保留語言標記 |
| `mixed` | 整區用 `<textarea>`，使用者直接編輯原始 Markdown |
| `text` | 單一 `<textarea>`（第一個 section 的 h1 標題另外用 `<input>`） |

### 即時預覽

任何表單變動（`input` 事件）觸發 `buildMd()` → `parseMd()` → 更新 `#preview` innerHTML。

`buildMd()` 依 section 的 `type` 重建 Markdown，確保輸出格式與原始 CLAUDE.md 一致。

### 存回檔案

「💾 存回 CLAUDE.md」按鈕：
1. 優先使用 `window.showSaveFilePicker`（File System Access API），建議檔名 `CLAUDE.md`
2. API 不支援時退回 `<a download>` 觸發下載

---

## Step 4：寫入檔案

用 Write 工具將生成的完整 HTML 寫入 `claude-editor.html`。

HTML 為單一自含檔案，無外部依賴。

---

## Step 5：回報完成

告知使用者：
- 已解析到哪些 section，各自判定為何種 type（一行一條，方便確認是否解析正確）
- `claude-editor.html` 已寫入專案根目錄
- 用瀏覽器開啟即可使用

---

## 設計原則

- **不假設區塊名稱**：所有 section 依實際標題動態處理，不寫死「架構」「關鍵檔案」等字串
- **類型降級**：無法判斷的內容一律降為 `mixed` 或 `text`，用原始 textarea 呈現，不遺漏任何內容
- **重建忠實**：`buildMd()` 輸出的 Markdown 結構必須與原始 CLAUDE.md 對應，存回後 diff 只有使用者修改的部分
