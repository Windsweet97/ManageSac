# 到校與課堂考勤接口

[操作步驟及流程圖](../README.md#到校與課堂考勤) · [校曆來源](school-calendar.md)

## 日期及時段

使用學校當地日期和 24 小時制。內建上課範圍為 2026-08-17 至 2027-06-13。匯入學校校曆後改讀該快照，不再套用內建學年邊界。假期優先，其次為明確標記的教學或家長會日，其餘週末休息。假期與週末例外補登須逐筆填原因。

到校判定採 08:00 至 08:01，課堂採開始時間含、結束時間不含。無個人課表的日期暫用以下示例時段，正式部署前請核對 [時段設定](../apps/backend/src/attendance/roll.ts) 和 [終端遲到判定](../apps/backend/src/attendance/attendance.controller.ts)。

| 上午        | 下午        |
| ----------- | ----------- |
| 08:20–09:05 | 13:30–14:15 |
| 09:15–10:00 | 14:25–15:10 |
| 10:20–11:05 | 15:30–16:15 |
| 11:15–12:00 | 16:25–17:10 |

同日同學生以開始時間識別課堂。調課前請先核對已點名的資料。已批准、已離校及已返校的假單參與計算，提前返校以返校時間截止。未批准、拒絕和撤回不計入。已儲存結果優先，清除後恢復依校曆和假單推算。原因會出現在學生與家長可見的歷程中，勿填醫療細節。

## 點名

以下路徑均需 Bearer JWT。GET `/api/attendance?date=2026-09-14` 依登入者權限回傳日期、時區、校曆及 rows。每列含學生、課程、slot、template、status、coverage、version 和 history。coverage 為 none、partial 或 full。

教師或管理員 POST `/api/attendance/batch`，將 version 替換為剛讀取的列版本。

```json
{
  "date": "2026-09-14",
  "changes": [
    {
      "studentId": "00000000-0000-4000-8000-000000000011",
      "slot": "08:20",
      "version": "<version>",
      "mark": "late",
      "note": "已核對到課時間"
    }
  ]
}
```

每次 1–300 列，同批全部成功才寫入。mark 可為 present、late、absent、early 或 clear。更正、清除、非上課日及准假重疊須附 note。未到開始時間不能手動點名。版本衝突回傳 409，請重讀後核對。

## 終端與 ManageBac

限管理員授權的後端轉接服務。以下為兩個獨立請求。終端先完成辨識，僅傳校內學生 ID 及事件資料。勿傳照片或人臉特徵。

POST `/api/attendance/import/face-terminal`

```json
{
  "eventId": "gate-20260914-001",
  "studentId": "00000000-0000-4000-8000-000000000011",
  "date": "2026-09-14",
  "slot": "arrival",
  "observedAt": "08:05"
}
```

超過 08:00 判為遲到。課堂事件以課程開始時間為 slot，觀測時間必須在該節內，晚於開始時間算遲到。

POST `/api/attendance/import/managebac`

```json
{
  "eventId": "mb-20260914-001",
  "studentId": "00000000-0000-4000-8000-000000000011",
  "date": "2026-09-14",
  "slot": "08:20",
  "mark": "present"
}
```

相同來源和 eventId 的同一事件可安全重試。內容衝突、已點名、假期或有准假重疊回傳 409，請人工核對。GET `/api/campus/exchange/managebac` 提供已寫入的快照，包含清除結果。需要動態准假狀態時讀取點名清單。廠商授權、學生 ID 對照、裝置驗證及同步排程仍待接入。

舊版 `/api/campus/import/{source}/attendance` 改用上述事件格式。原本的 `POST /api/campus/attendance` 已停用，請改用 batch。舊自由文字紀錄保留在校園服務供查閱，不自動配對新課節。
