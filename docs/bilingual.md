# ManageSac · 中英文切換

此版以 main 的 f41f443 為基礎，合入 PR #1 的 d3685bd。保留原有 0004_campus 遷移和外賣歷史資料。已部署上一版的開發環境需按新版鎖檔重新安裝相依套件，無需重置資料庫。全新環境請參考 README 的啟動指令。

- 在登入頁或頂欄選 English，按中文切回原介面。瀏覽器將選擇存為 managesac.locale。無法使用本機儲存時，本頁仍可切換。
- 工作台 /workspace 顯示外賣統計。校園服務 /campus 包含請假及其餘模組。門衛登入後預設進入 /takeout/gate，從導覽列進入請假核驗。
- 語言設定不修改請假狀態、欄位名稱或選項的 API 值。學生填寫的事由、公告正文、作業與審批意見保留原文。英文字典在 apps/frontend/src/lib/en.json。未收錄的訊息會保留原文。
- 示範時以學生 A 送出假單，再切到家長 A、教師 A、管理員依序處理。切換帳號後要重新開啟校園服務。門衛只能核驗有效時段的放行及待返校紀錄。
- pnpm test 執行各套件測試。另可於獨立的空白示例庫成功啟動後執行 node scripts/campus-smoke.mjs，該腳本會新增資料。

## English

Use **English** on the sign-in page or in the top bar. Select **中文** to switch back. The choice is saved locally when browser storage is available. Switching language keeps form inputs and does not translate personal messages or alter stored records.

Open **Campus services → Leave and gate passes** to request leave. In the demo, use Student A, Parent A, Teacher A and Administrator in sequence. Gate staff can open **Leave verification** to check departures and returns. **Dashboard** shows today's pickup summary for authorised staff.
