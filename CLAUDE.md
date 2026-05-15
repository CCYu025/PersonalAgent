# PersonalAgent

## 專案概述

個人工作助理 App，核心功能：匯報（Report）+ 排程（Schedule），串接 Claude API 實現記憶與智慧建議。無聊天功能，只做「今日工作確認」與「排程管理」兩個核心工作流。

## 快速啟動

```bash
# 啟動全服務（後端 + 前端 + 自動開啟瀏覽器）
start.bat            # Windows 雙擊
python start.py      # 命令列

# 個別啟動
cd backend && python -m uvicorn main:app --port 8001
cd frontend && npm run dev
```

## 架構

| 層 | 技術 | Port |
|---|---|---|
| 前端 | React + Vite | 5173 |
| 後端 | FastAPI | 8001 |
| 資料庫 | SQLite (`backend/agent.db`) | — |
| AI | claude-sonnet-4-6 | — |

## 關鍵檔案

| 檔案 | 職責 |
|---|---|
| `backend/routers/report.py` | 匯報流程：SSE emit、confirm、排程刪除 |
| `backend/services/claude_service.py` | system prompt 組合、streaming、feedback |
| `backend/services/memory_service.py` | Layer 2 寫入、Layer 3 彙整 |
| `backend/database.py` | SQLite 連線、init_db、cleanup_stale_pending_undo |
| `frontend/src/App.jsx` | 主畫面邏輯、undo timer（頂層 useEffect）|
| `frontend/src/api.js` | 所有後端 API 呼叫封裝 |
| `.claude/agents/pa-reviewer.md` | 程式碼審查子代理人定義 |

## 核心不變量

這些規則反映已測試的架構決策，修改前須審慎評估：

- **Task 狀態機**：`pending` → `pending_undo` → `done`，不可跳過或逆回
- **Undo DB 機制**：確認後**立即**寫入 `pending_undo`（非前端計時控制）；5 秒後前端呼叫 `PATCH /api/tasks/{id}/commit` 轉 `done`
- **排程確認刪除**：`/report/confirm` 接收 `schedule_ids`，透過 DB `id` 直接刪除排程（不依賴字串比對）
- **SSE 端點**：`GET /api/report` 必須回傳 `StreamingResponse`；SSE 事件順序固定為 `completed_task` → `schedule_task` → `chunk` → `done`，不得調動或刪除
- **stream_report 雙分支**：`completed_today` 非空時改用評估型 prompt（40 字以內，評估成效並給建議）；空時使用摘要型 prompt（30 字以內）；兩分支不得合併
- **Claude 輸出格式**：`stream_report` prompt 要求 Claude **只輸出一句純文字**情境評估／摘要（不加「- 」，不得輸出任何 bullet 或列表）；待辦任務清單**嚴格來自排程**，Claude 不新增任何可勾選任務；前端 `onChunk` 取 buffer 第一行更新 `reportSummary` state 顯示於任務清單上方
- **排程 badge**：`TaskItem` 對 `scheduleId != null` 的任務顯示「排程」標籤；所有任務預設未勾選，不論來源
- **System prompt 順序**：個人設定 > Layer 3 長期記憶 > Layer 2 近 3 天 > 今日排程（已列出，勿重複生成）
- **System prompt 排除清單**：`build_system_prompt` 必須將 `completed_today` 作為獨立「絕對排除清單」傳入，防止 Claude 重新列出當日已確認的工作
- **冷啟動**：settings 空 AND memories 空 → 不呼叫 Claude，回傳 `cold_start` 事件引導填設定
- **孤兒排程清理**：`cleanup_stale_pending_undo`（啟動時執行）會刪除今日已 done 且描述相同的 active 排程，彌補舊版 scheduleId 未傳導致排程無法刪除的問題；已知邊界條件：同日同描述的多筆排程會被全數刪除
- **SSE terminated 旗標**：`streamReport`（`api.js`）在 `cold_start`、`done`、`error` 三個 terminal 事件 callback 呼叫前設置 `terminated = true`；`onerror` 首先檢查此旗標——FastAPI StreamingResponse generator 結束後伺服器會關閉 HTTP 連線，瀏覽器 EventSource 會誤觸 `onerror`，旗標防止 `onError` callback 被重複執行導致 state 不一致；**不可移除此旗標邏輯**
- **排程修改限制**：`PATCH /schedules/{id}` 只允許 `status='active'` 的排程被修改；`pending_undo` 狀態（undo 視窗期間）的排程回傳 409——修改排程狀態機時須同步評估此防衛邏輯
- **敏感檔案**：`backend/.env` 含 API Key，**絕對不能 commit**；`backend/agent.db` 是本地資料，也不 commit

## 必要工作流程

**每次修改程式碼後**，在回報完成前必須執行驗證工作流：

```
/verify
```

`/verify` 會依序執行：
1. **自我驗證**：對照 CLAUDE.md 核心不變量，逐一驗證修改的程式碼
2. **pa-reviewer**：僅在自我驗證通過後，呼叫 pa-reviewer 子代理人做完整審查

兩個步驟都通過才算完成。自我驗證失敗時直接停止，不進入 pa-reviewer。

## 測試方法

1. 執行 `start.bat`，等待瀏覽器開啟 `http://localhost:5173`
2. 匯報流程：點擊「匯報」→ header 顯示日期（如「5月14日（三）下午02:27」）→ Claude 情境摘要顯示於任務上方 → 排程項目以原文出現並附「排程」badge → 所有任務預設未勾選 → 勾選確認 → 5 秒後再次匯報 → 已確認項目不再出現 → 排程頁面確認該排程消失
3. 排程流程：新增排程 → 5 秒 Undo 視窗 → 排程出現在列表
4. 瀏覽器 console 無 React render 錯誤

## 敏感檔案清單

| 檔案 | 原因 |
|---|---|
| `backend/.env` | ANTHROPIC_API_KEY |
| `backend/agent.db` | 本地用戶資料（tasks / schedules / memories）|
