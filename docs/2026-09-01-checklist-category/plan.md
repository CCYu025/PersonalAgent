# 清單分頁 + Task 分類系統 — 實作計畫

來源：`docs/2026-09-01-checklist-category/spec.md`

## Traceability Table（AC → Task 對照）

| AC ID | AC 標題 | Task ID(s) |
|-------|---------|-----------|
| AC-1 | 清單分頁顯示於導覽列 | T-2, T-3 |
| AC-2 | 清單分頁列出所有未完成排程並依日期分段 | T-1, T-2, T-4 |
| AC-3 | 清單分頁打勾完成套用既有撤銷機制 | T-1, T-2, T-5 |
| AC-4 | 清單分頁依基本類別篩選 | T-2, T-4, T-6 |
| AC-5 | 新建排程時基本類別為必填 | T-1, T-2, T-7 |
| AC-6 | 新建排程可選擇性設定專案類別 | T-1, T-2, T-8 |
| AC-7 | 建立新專案類別 | T-1, T-2, T-9 |
| AC-8 | confirm 流程正確複製分類到 task | T-1, T-10 |
| AC-9 | 舊資料相容 | T-1, T-7 |

---

## Tasks

#### T-1：資料庫 schema 遷移 — projects 表、schedules/tasks 新增 category、project_id 欄位 [(infra)]
refs: AC-2, AC-3, AC-5, AC-6, AC-7, AC-8, AC-9
估時: 3
風險: 中 — SQLite `ALTER TABLE ADD COLUMN` 搭配 `CHECK`/`FK` 約束，需在既有已存在資料的 `agent.db` 上做首次遷移，須確認語法相容性與舊資料回填正確性

實作重點：
- `database.py` 新增 `migrate_schema()`（於 `init_db()` / lifespan 中呼叫）：以 `PRAGMA table_info` 檢查 `schedules`/`tasks` 是否已有 `category`、`project_id` 欄位，缺少則以 `ALTER TABLE ... ADD COLUMN` 補上；`category` 一律 `NOT NULL DEFAULT '未分類'` 並套用 `CHECK(category IN ('工作','生活','學習','健康','其他','未分類'))`（滿足 NFR-1）
- 新增 `projects` 資料表（`id`、`name UNIQUE`、`created_at`），`schedules`/`tasks` 的 `project_id` 為可空的 FK `REFERENCES projects(id)`
- `schedules.status` 的 `CHECK` 約束擴充為 `CHECK(status IN ('active','pending_undo','pending_complete'))`，新增的 `pending_complete` 值供 T-5 的「清單頁打勾完成」流程專用，與既有「新增排程未確認」用途的 `pending_undo` 區隔（見技術決策記錄）
- 既有資料（沒有 `category` 欄位的舊 row）遷移後自動落在 `DEFAULT '未分類'`，需驗證應用程式不因欄位缺值出錯（AC-9）
- 這是資料/API 行為類變更：CHECK 約束與遷移正確性沿用專案現行的手動驗證慣例（見 `CLAUDE.md`「測試方法」一節；本次不新增 pytest 骨架，維持現行做法）——以 `sqlite3` CLI 或臨時腳本檢查 schema、嘗試寫入不合法 `category` 值應被資料庫拒絕、確認舊資料 `category` 落在「未分類」

AC 摘要：
- AC-2 Then：該分頁顯示所有 active 排程，並分成「已過期」「今天」「未來」三個區段呈現，每筆排程各自出現在對應區段
- AC-3 Then：該項目狀態變為 pending_undo 並顯示 5 秒可撤銷提示；5 秒內未撤銷，該 schedule 被刪除，對應資料寫入 tasks 表且帶有原本的 category 與 project_id
- AC-5 Then：表單阻擋送出並提示需選擇基本類別；基本類別下拉選項僅包含「工作/生活/學習/健康/其他」，不包含「未分類」
- AC-6 Then：排程仍可成功建立，project_id 為 null；若使用者點開後選擇既有專案或輸入新名稱建立，則該排程的 project_id 對應到選定或新建的專案
- AC-7 Then：projects 表新增一筆對應紀錄，且目前操作的排程/任務的 project_id 指向該新建專案；之後其他任務可從既有清單選到此專案
- AC-8 Then：新建的 task 紀錄的 category 與 project_id 與原 schedule 相同，且結果以後端反查 schedule 為準（即使前端傳入不同或未傳分類值，結果不受影響）
- AC-9 Then：這些既有紀錄的 category 欄位值為「未分類」，應用程式不因欄位缺值而出錯；「未分類」不會出現在新建任務表單的可選類別選項中

---

#### T-2：前端 component test 環境建置 — Vitest + React Testing Library [(infra)]
refs: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7
估時: 1.5
風險: 低 — 標準套件安裝與設定；專案目前完全沒有任何前端自動化測試（`frontend/package.json` 無 vitest / `@testing-library/*`，也無 `docs/testing.md`）

實作重點：
- 安裝 `vitest`、`@testing-library/react`、`@testing-library/jest-dom`、`jsdom` 為 devDependencies
- `vite.config.js` 或新增 `vitest.config.js` 設定 `test.environment = 'jsdom'`，加入 npm script `"test": "vitest run"`
- 這是本次所有「UI 邏輯類」AC（導覽列順序、日期分段、打勾撤銷倒數、篩選 chips、表單必填、combobox 展開/建立）component test 的共同基礎，之後任務不需重複建置環境

AC 摘要：
- AC-1 Then：依序看到「匯報」「清單」「排程」三個分頁選項，「清單」位於中間
- AC-2 Then：該分頁顯示所有 active 排程，並分成「已過期」「今天」「未來」三個區段呈現，每筆排程各自出現在對應區段
- AC-3 Then：該項目狀態變為 pending_undo 並顯示 5 秒可撤銷提示；5 秒內未撤銷，該 schedule 被刪除，對應資料寫入 tasks 表且帶有原本的 category 與 project_id
- AC-4 Then：清單只顯示該類別的項目，其餘類別項目被隱藏；選擇「全部」可取消篩選
- AC-5 Then：表單阻擋送出並提示需選擇基本類別；基本類別下拉選項僅包含「工作/生活/學習/健康/其他」，不包含「未分類」
- AC-6 Then：排程仍可成功建立，project_id 為 null；若使用者點開後選擇既有專案或輸入新名稱建立，則該排程的 project_id 對應到選定或新建的專案
- AC-7 Then：projects 表新增一筆對應紀錄，且目前操作的排程/任務的 project_id 指向該新建專案；之後其他任務可從既有清單選到此專案

---

#### T-3：清單分頁骨架與導覽列調整
refs: AC-1
估時: 1.5
風險: 低

實作重點：
- `App.jsx` 的 `VIEWS` 新增 `CHECKLIST`，toolbar 按鈕順序改為「匯報」「清單」「排程」（清單按鈕插入於匯報與排程之間）
- 新增 `ChecklistPage` 容器（初期可先渲染空殼，實際列表邏輯由 T-4 補上）
- UI 邏輯類 AC：以 component test（Vitest + RTL，見 T-2）斷言 toolbar 內三個按鈕的渲染順序與文字；不使用 Playwright（純 DOM 順序斷言，jsdom 已足夠，非真實排版問題）

AC 摘要：
- AC-1 Then：依序看到「匯報」「清單」「排程」三個分頁選項，「清單」位於中間

---

#### T-4：清單分頁列表串接與日期分段呈現
refs: AC-2
估時: 2.5
風險: 中 — 「已過期/今天/未來」的日期邊界判斷需以本機日期（非 UTC）比較，避免時區誤判

實作重點：
- 呼叫既有 `GET /schedules`（已在 T-1 擴充回傳欄位含 `category`、`project_id`），前端依 `schedule.date` 與今日日期比較分成三組
- 三段各自渲染區段標題與該組排程，沿用 `ScheduleItem` 顯示風格（新建 `ChecklistItem` 或擴充既有元件）
- UI 邏輯類 AC：component test 準備「過去/今天/未來」三種日期的假資料，斷言各自出現在對應區段標題下；不需要 Playwright（純資料分組與 DOM 內容斷言，非真實排版/像素問題）

AC 摘要：
- AC-2 Then：該分頁顯示所有 active 排程，並分成「已過期」「今天」「未來」三個區段呈現，每筆排程各自出現在對應區段

---

#### T-5：清單分頁打勾完成與 5 秒撤銷機制
refs: AC-3
估時: 4
風險: 高 — 新的 schedule 狀態轉換（完成用途）需與既有「新增排程」的 pending_undo 狀態語意區隔；且清單頁是逐項即時觸發（非匯報頁的「勾選多筆→按確認」批次模式），需要每個項目各自獨立倒數，不能沿用 `App.jsx` 現有單一全域 `undoItems`/`ConfirmBar` 架構

實作重點：
- 新增後端端點：`PATCH /schedules/{id}/complete`（`active → pending_complete`，只允許 `active` 狀態被觸發，比照既有 `PATCH /schedules/{id}` 的 409 防衛邏輯）；`PATCH /schedules/{id}/complete-commit`（只允許 `pending_complete` 狀態；交易內反查該 schedule 的 `category`/`project_id`，寫入 `tasks`（`status='done'`、`source='schedule'`），再刪除該筆 schedule）；`PATCH /schedules/{id}/complete-undo`（`pending_complete → active`）
- 前端：`ChecklistItem` 自行管理本地 pending/倒數狀態（不透過 `App.jsx` 全域 `undoItems`），點擊打勾立即呼叫 `complete`，本地 `setTimeout` 5 秒後呼叫 `complete-commit` 並從清單移除該項；倒數期間顯示「已完成（Ns）撤銷」，點擊撤銷呼叫 `complete-undo` 並還原 checkbox
- 需同時規劃兩層驗證：(1) 後端 API 行為（`active→pending_complete→寫入 tasks 並刪除 schedule`，`category`/`project_id` 正確複製）沿用專案現行手動驗證慣例；(2) 前端倒數與撤銷的 UI 行為用 component test（Vitest + RTL + `vi.useFakeTimers` 推進時間），斷言倒數文字出現、5 秒後項目從清單消失、撤銷後項目還原為 active 狀態
- 迴歸檢查（NFR-2）：確認本次改動未觸碰匯報頁 `confirmReport`/`commitTask` 與排程頁 `commitSchedule` 既有呼叫路徑

AC 摘要：
- AC-3 Then：該項目狀態變為 pending_undo 並顯示 5 秒可撤銷提示；5 秒內未撤銷，該 schedule 被刪除，對應資料寫入 tasks 表且帶有原本的 category 與 project_id

---

#### T-6：清單分頁基本類別篩選 chips
refs: AC-4
估時: 1.5
風險: 低

實作重點：
- 新增 `CategoryChips` 元件，選項為「全部」＋5 個固定基本類別，點擊 chip 過濾 T-4 已取得的清單資料（前端 client-side filter，單機應用資料量小，不需後端篩選 API）
- UI 邏輯類 AC：component test 準備多類別假資料，點擊個別 chip 斷言只剩該類別項目渲染、其餘不在文件中；點擊「全部」斷言恢復顯示全部

AC 摘要：
- AC-4 Then：清單只顯示該類別的項目，其餘類別項目被隱藏；選擇「全部」可取消篩選

---

#### T-7：新增排程表單 — 基本類別必填
refs: AC-5, AC-9
估時: 1.5
風險: 低

實作重點：
- 新增 `frontend/src/constants.js`：`CATEGORIES = ['工作','生活','學習','健康','其他']`（不含「未分類」），供 `AddScheduleForm` 下拉與 T-6 篩選 chips 共用
- `AddScheduleForm` 新增基本類別 `<select>`，未選擇時阻擋 `handleConfirm` 送出並顯示提示文字；`POST /schedules`（T-1 已擴充 schema）body 加入 `category`
- UI 邏輯類 AC：component test 斷言（1）未選類別點擊「確認新增」不觸發 `onAdd` 且顯示提示文字，（2）下拉選項清單內容恰為 5 個固定值、不含「未分類」——此斷言同時滿足 AC-9 對「未分類不出現在新建表單選項」的要求

AC 摘要：
- AC-5 Then：表單阻擋送出並提示需選擇基本類別；基本類別下拉選項僅包含「工作/生活/學習/健康/其他」，不包含「未分類」
- AC-9 Then：這些既有紀錄的 category 欄位值為「未分類」，應用程式不因欄位缺值而出錯；「未分類」不會出現在新建任務表單的可選類別選項中

---

#### T-8：新增排程表單 — 專案類別可選 combobox（選既有專案）
refs: AC-6
估時: 2
風險: 中 — 專案目前未安裝任何 combobox/autocomplete 套件（`package.json` 僅有 `date-fns`、`react-day-picker`），需自行實作文字輸入＋下拉過濾清單，互動與鍵盤可及性需自行處理

實作重點：
- `AddScheduleForm` 新增可收合區塊「＋ 設定專案類別」，預設收合、`project_id` 維持 `null`；點開後顯示 `ProjectCombobox`（文字輸入 + `GET /projects` 過濾清單），仿照現有 `date-picker-popover` 的展開/收合模式
- 選擇既有專案時設定 `project_id`；不點開直接送出時 `project_id` 維持 `null`（`POST /schedules` body 帶入 `project_id: null`）
- UI 邏輯類 AC：component test 斷言（1）預設不渲染 combobox 內容，（2）點開後可從假資料清單選取、選取後 `project_id` 反映在送出的 payload

AC 摘要：
- AC-6 Then：排程仍可成功建立，project_id 為 null；若使用者點開後選擇既有專案或輸入新名稱建立，則該排程的 project_id 對應到選定或新建的專案

---

#### T-9：專案類別 combobox — 建立新專案
refs: AC-7
估時: 1.5
風險: 中 — 需防範重複建立同名專案（DB `UNIQUE` 約束 + 前端僅在無完全相符項目時顯示「建立」選項的 best-effort 防護，無法完全排除競態）

實作重點：
- 新增後端 `POST /projects`（`name`），DB `UNIQUE(name)` 約束防重；`ProjectCombobox` 在輸入值與清單中既有項目皆不完全相符時，顯示「建立「{輸入值}」」選項
- 點擊建立後呼叫 `POST /projects`，成功後將回傳的 `project_id` 設回目前操作中的排程/任務，並將新專案加入本地清單供本次表單其餘互動即時可選
- 「之後其他任務可從既有清單選到此專案」屬於資料行為（`GET /projects` 已持久化新資料，重新開啟 combobox 會 refetch），沿用現行手動驗證慣例確認；「建立」互動本身以 component test 斷言（顯示「建立」選項、點擊後呼叫對應 API、`project_id` 更新）

AC 摘要：
- AC-7 Then：projects 表新增一筆對應紀錄，且目前操作的排程/任務的 project_id 指向該新建專案；之後其他任務可從既有清單選到此專案

---

#### T-10：report/confirm 流程改為後端反查 schedule 分類複製到 task
refs: AC-8
估時: 2
風險: 中 — 現行 `ConfirmBody.schedule_ids` 是與 `task_ids`「隱含同序、同長」但非強制配對的陣列（僅在「匯報頁可勾選任務一律源自排程」此既有前提成立時才對齊），本次需將此隱含假設明確化為必要條件

實作重點：
- 不改變 `ConfirmBody` 現有三個平行陣列（`task_ids`、`descriptions`、`schedule_ids`）結構，但將 `schedule_ids` 從現行「非必要、僅用於刪除」改為「與 `task_ids` 等長、逐一對應」的必要欄位；後端以 `zip(task_ids, descriptions, schedule_ids)` 逐筆反查該 `schedule_id` 的 `category`/`project_id` 寫入新建 `task`（不採用前端傳入的分類值）
- 若未來出現非排程來源的可勾選任務（目前架構下不存在此情形，Claude 不新增可勾選任務，見 CLAUDE.md 核心不變量），需在 `schedule_ids` 對應位置傳 `null` 並回退為 `category='未分類'`、`project_id=null`；本次先以現行「任務必源自排程」前提實作，並在程式碼註明這是隱含假設而非型別保證
- 資料/API 行為類 AC：沿用現行手動驗證慣例（見 `CLAUDE.md`「測試方法」）——建立帶 `category`/`project_id` 的排程、走完整匯報確認流程、查詢 `tasks` 表確認 `category`/`project_id` 與原 schedule 相符，並刻意於前端故意不送或送錯分類值，驗證後端反查結果不受影響
- 迴歸檢查（NFR-2）：SSE 事件順序（`completed_task → schedule_task → chunk → done`）與既有 undo 5 秒機制不受本次 confirm 端點調整影響

AC 摘要：
- AC-8 Then：新建的 task 紀錄的 category 與 project_id 與原 schedule 相同，且結果以後端反查 schedule 為準（即使前端傳入不同或未傳分類值，結果不受影響）

---

## 執行順序

1. T-1（DB schema 遷移，含 `projects` 表與 `pending_complete` 狀態擴充）
2. T-2（前端 component test 環境；可與 T-1 平行進行）
3. T-3（清單分頁骨架與導覽列）
4. T-4（清單列表與日期分段；依賴 T-1、T-3）
5. T-7（新增排程表單基本類別必填；依賴 T-1）
6. T-8（新增排程表單專案類別 combobox；依賴 T-1、T-7 的表單結構）
7. T-9（建立新專案；依賴 T-8）
8. T-5（清單頁打勾完成 5 秒撤銷；依賴 T-1、T-4）
9. T-6（清單頁類別篩選 chips；依賴 T-4、T-7 的 `CATEGORIES` 常數）
10. T-10（confirm 流程反查分類；依賴 T-1，且需要 T-7 讓排程可帶 category 以利驗證）

---

## 技術決策記錄

- **`schedules.status` 新增第三個值 `pending_complete`**：清單頁「打勾完成」與既有「新增排程未確認」是兩種不同語意的 5 秒撤銷情境，若共用同一個 `pending_undo` 值，`cleanup_stale_pending_undo()`（伺服器重啟時把所有 `pending_undo` 一律重置回 `active`）等既有邏輯將無法區分兩者。新增獨立狀態值可讓既有「新增排程」流程完全不受影響，符合 NFR-2。
- **清單頁採「逐項獨立倒數」而非沿用 `App.jsx` 現有全域單一 `undoItems`/`ConfirmBar` 批次架構**：spec FR-3 提到「與匯報頁一致的 5 秒可撤銷機制」，經對照 AC-3 的 Given/When/Then（單次點擊立即觸發 pending 狀態，無「勾選多筆→按確認」步驟）與括號註記「（active → pending_undo → 寫入 tasks 並刪除該筆 schedule）」，判斷「一致」指的是狀態轉換機制本身，而非批次確認的 UI 流程；清單頁需支援多個項目同時獨立倒數，因此在 `ChecklistItem` 內自行管理本地計時器。
- **`report/confirm` 的 `schedule_ids` 從輔助刪除清單改為與 `task_ids` 等長必要對應**：為滿足 FR-7／AC-8 需要逐筆反查對應 schedule 的分類，同時盡量不變動既有 API 形狀（維持三個平行陣列而非改為物件陣列），前提是現行「匯報頁可勾選任務必源自排程」的既有不變量持續成立。
- **基本類別固定清單（CATEGORIES）在前端 `constants.js` 與後端 `CHECK` 約束各自維護一份**，不做跨語言單一來源；未來調整固定類別列表時兩處需同步修改。
- **專案類別 combobox 為自行實作**（文字輸入 + 下拉過濾 + 動態「建立」選項），不引入新的 UI 套件依賴，理由見 T-8/T-9 風險欄位。
- **前端 component test 環境（Vitest + React Testing Library + jsdom）為本次新增**：專案先前完全沒有自動化前端測試，也沒有 `docs/testing.md`；後端則維持現行的手動驗證慣例（`CLAUDE.md`「測試方法」一節），本次不新增 pytest 骨架。
- **未使用 Playwright**：本次所有涉及畫面的 AC（導覽列順序、日期分段、打勾撤銷倒數、篩選 chips、表單必填、combobox）皆屬 DOM 結構/邏輯層級的斷言，component test（jsdom）已足夠覆蓋，沒有真實排版、像素量測或捲動類的驗收條件，因此未規劃引入 Playwright（專案目前也沒有 `playwright.config.ts`）。

沒有發現 spec 假設與既有系統設計衝突的項目，故無「衝突事項」章節。
