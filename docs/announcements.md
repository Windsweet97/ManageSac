# 校園公告與週報接口

首頁僅讀取公告摘要，不需下載學生、假單或作業。所有請求使用目前登入帳號的 `Authorization: Bearer <JWT>`。週報內容與欄目由發行人或可信轉接服務提供，ManageSac 不會讀取飛書帳號或代替讀者取得文件權限。

| 請求                                   | 權限         | 行為                                                                            |
| -------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| GET /api/campus/announcements          | 已登入       | 列出有效的全校公告與週報。回傳 version、timeZone、items，按開始時間由新到舊排列 |
| POST /api/campus/notice                | 管理員、校長 | 建立公告。data.渠道 可為全校、週報、LED、午間廣播                               |
| POST /api/campus/import/feishu/weekly  | 管理員       | 按以下格式發布飛書週報                                                          |
| POST /api/campus/import/lark/weekly    | 管理員       | 同一格式發布 Lark 週報                                                          |
| POST /api/campus/notice/{id}           | 管理員、校長 | 傳入目前 revision 及 state 設為「已撤下」。版本衝突時重新讀取                   |
| GET /api/campus/exchange/led 或 /radio | 管理員       | 供展示設備或廣播端讀取有效稿件。radio 完整路徑為 /api/campus/exchange/radio     |

## 轉接服務送入的 JSON

以下為示例資料。請換成本期實際網址、時間與段落 ID。開始時間包含在有效期，結束時間不包含，均使用 SCHOOL_TIME_ZONE。

```json
{
  "data": {
    "標題": "第 18 週週報",
    "內容": "本期包含返校提醒、學習方法及高中電子報。",
    "開始": "2027-01-04T08:00",
    "結束": "2027-01-11T08:00",
    "週報連結": "https://school.feishu.cn/wiki/ExampleDocument",
    "通知": "ExampleNotice",
    "方法分享": "ExampleStudy",
    "高中電子報": "ExampleHighSchool"
  }
}
```

可選欄目為通知、推薦、方法分享、群星閃耀時、宿舍管理、初中電子報、高中電子報、校園電台。從飛書複製某一節的連結，將井號後的部分作為欄目值。未提供的欄目不會產生按鈕。原文支援 HTTPS 的 feishu.cn、larksuite.com 及其子網域下的 wiki 與 docx 文件。儲存時移除查詢參數與原有錨點。

## 同步與撤下

1. 未來由校方後端取得授權、讀取本期資料並轉成上述 JSON。只有標題、摘要、發布時段和連結會進入首頁。請確認摘要適合全校閱讀。
2. 匯入成功會傳回 id 和 state。若相同文件網址已有未撤下的週報，回傳既有 id 及 duplicate 為 true，不覆蓋內容。重發或更正前請先撤下原紀錄。
3. 首頁項目有 id、title、summary、startsAt、endsAt、sections。週報另有 reportUrl。每個 section 包含 title 與 url。外部連結在新分頁打開，原文件的權限仍由飛書或 Lark 管理。
4. 首頁每 30 秒重新讀取，回到前景或手動更新也可立即刷新。失敗時顯示重試，外賣統計與公告分別載入。

## 驗證

以獨立空白示例庫完成初始化並啟動後，在另一個終端機執行 `node scripts/campus-smoke.mjs`。此測試新增資料，使用預設 UTC+8 和後端 3001。涵蓋跨角色限制、時段、撤下、渠道隔離、文件網域檢查、並發去重和段落連結。不要對正式資料庫執行。
