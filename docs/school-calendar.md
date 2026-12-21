# SAIE 2026–27 校曆

校曆依學校時區判定今天。每分鐘及切回分頁時重新讀取。日期含首尾兩天，未標記的日期不代表停課。此版只涵蓋 2026 年 8 月至 2027 年 6 月。

- 8 月 6 日返校對象與 3 月 19 日活動名稱尚待校方確認。9 月與 5 月的測試暫記為 MAP testing，名稱請依學校公告。
- 連假依圖中標記及復課日期補入相連週末。聖誕假期按 12 月 19 日至 1 月 3 日展示，1 月 4 日復課。春節假期按 1 月 25 日至 2 月 14 日展示，2 月 15 日復課。
- 教學週依原圖 W0 至 W38 編排。W7 只標示十月首週。每月教學日及學期總數取自原圖。
- 雙語事件位於 apps/backend/src/campus/school-calendar.ts。月份、教學週和資料型別位於 packages/shared/src/school-calendar.ts。

## ManageBac 接口

所有呼叫使用既有 Bearer JWT。GET /api/campus/calendar 回傳 today、zone、source 與 events。POST /api/campus/import/managebac/calendar 限管理員匯入**整學年的完整事件清單**。與單一學生的 schedule 接口分開。

以下 JSON 只示意格式，請勿用單筆示例替換正式校曆。每次成功寫入均以本次清單取代原有事件。尚未啟用自動下載、第三方授權或同步排程。

```json
{
  "events": [
    {
      "id": "finals-s1",
      "start": "2027-01-11",
      "end": "2027-01-13",
      "type": "teaching",
      "zh": "第一學期期末考試",
      "en": "Semester 1 finals"
    }
  ]
}
```

單日事件的兩個日期相同。每次 1 至 300 筆，ID 須唯一。類別為 teaching、campus、activity、conference、holiday 或 festival。匯入寫入 campus_records 與審計紀錄，無須新增遷移。格式錯誤拒絕整批，保留上一版。

匯入後事件來源顯示 ManageBac，教學週仍採用原校曆，原圖教學日統計會隱藏。下一學年需調整月份、教學週與日期邊界。scripts/campus-smoke.mjs 會寫入測試校曆，只可在可拋棄的示例庫執行。
