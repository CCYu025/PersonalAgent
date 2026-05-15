# /verify — 實作驗證工作流

完成程式碼實作後執行此 workflow。**Step 1 通過才能進入 Step 2，否則停止。**

---

## Step 1：自我驗證

### 1-A 取得不變量清單

讀取 `CLAUDE.md`，提取「核心不變量」段落的所有條目，作為本次驗證的 checklist。

### 1-B 確認修改範圍

```bash
git diff --name-only HEAD
```

只關注 `backend/` 或 `frontend/` 路徑下的 `.py`、`.jsx`、`.js`、`.css` 檔案。若無此類修改，輸出「無程式碼修改，略過驗證」並結束。

### 1-C 讀取修改的檔案

讀取 Step 1-B 列出的每個檔案。

### 1-D 逐一驗證不變量

對 Step 1-A 提取的**每一條**不變量，在修改的程式碼中找到對應實作並確認符合。

### 1-E 輸出結果並決定是否繼續

**全部通過：**

```
## Step 1 自我驗證：✓ 通過
- [不變量名稱] ── ✓
- ...
→ 進入 Step 2 pa-reviewer
```

**有任何問題：**

```
## Step 1 自我驗證：✗ 失敗，停止執行

### 問題清單
1. [不變量名稱] ── [問題描述]
   建議修正：[修正方向]

⛔ 請先修正以上問題，再重新執行 /verify
```

**若 Step 1 失敗，立即停止，不執行 Step 2。**

---

## Step 2：pa-reviewer（僅 Step 1 通過後執行）

呼叫 `pa-reviewer` 子代理人，執行完整的結構性程式碼審查。

pa-reviewer 通過後，輸出：

```
## /verify 完成

Step 1 自我驗證 ✓
Step 2 pa-reviewer ✓

實作已確認符合 PersonalAgent 規範，可回報完成。
```

pa-reviewer 若發現問題（審查結果含 ✗），輸出：

```
## /verify 未通過

Step 1 自我驗證 ✓
Step 2 pa-reviewer ✗ — 見以上問題清單

請修正後重新執行 /verify
```
