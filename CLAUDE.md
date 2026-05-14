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
- **SSE 端點**：`GET /api/report` 必須回傳 `StreamingResponse`；排程 task 先以 `schedule_task` 事件 emit，Claude 只補充非排程項目
- **System prompt 順序**：個人設定 > Layer 3 長期記憶 > Layer 2 近 3 天 > 今日排程（已列出，勿重複生成）
- **冷啟動**：settings 空 AND memories 空 → 不呼叫 Claude，回傳 `cold_start` 事件引導填設定
- **敏感檔案**：`backend/.env` 含 API Key，**絕對不能 commit**；`backend/agent.db` 是本地資料，也不 commit

## 必要工作流程

**每次修改程式碼後**，在回報完成前必須執行 pa-reviewer 子代理人：

```
/pa-reviewer
```

不得跳過此步驟。pa-reviewer 通過才算完成。

## 測試方法

1. 執行 `start.bat`，等待瀏覽器開啟 `http://localhost:5173`
2. 匯報流程：點擊「匯報」→ 排程項目以原文出現（非 Claude 重新生成）→ 勾選確認 → 5 秒後再次匯報 → 已確認項目不再出現 → 排程頁面確認該排程消失
3. 排程流程：新增排程 → 5 秒 Undo 視窗 → 排程出現在列表
4. 瀏覽器 console 無 React render 錯誤

## 敏感檔案清單

| 檔案 | 原因 |
|---|---|
| `backend/.env` | ANTHROPIC_API_KEY |
| `backend/agent.db` | 本地用戶資料（tasks / schedules / memories）|
