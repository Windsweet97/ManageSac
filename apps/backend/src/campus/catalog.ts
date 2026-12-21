type ModuleSpec = {
  name: string;
  writers: string[];
  fields: Record<string, string>;
  initial: string;
  global?: boolean;
  readers?: string[];
  steps?: Record<string, Record<string, string[]>>;
};
const office = ['Admin'];
const family = ['Student', 'Parent'];
const teaching = ['Teacher', 'Admin'];
const service = [...family, ...office];
const order = {
  writers: family,
  readers: service,
  initial: '待受理',
  steps: { 待受理: { 已受理: office, 已取消: family, 已拒絕: office }, 已受理: { 已領取: office } },
};
export const catalog: Record<string, ModuleSpec> = {
  leave: {
    name: '請假與出入校',
    writers: family,
    initial: '待家長確認',
    fields: {
      假別: '病假|事假|公假|其他',
      開始: 'datetime-local',
      結束: 'datetime-local',
      去向: 'text',
      事由: 'textarea',
    },
    steps: {
      待家長確認: { 待班主任審批: ['Parent'], 已拒絕: ['Parent'] },
      待班主任審批: { 待行政審批: ['Teacher'], 已拒絕: ['Teacher'] },
      待行政審批: { 已批准: office, 已拒絕: office },
      已批准: { 已離校: ['SecurityGuard'] },
      已離校: { 已返校: ['SecurityGuard'] },
    },
  },
  schedule: {
    name: '課表與校曆',
    writers: teaching,
    fields: {
      課程或活動: 'text',
      任課教師: 'text',
      地點: 'text',
      開始: 'datetime-local',
      結束: 'datetime-local',
    },
    initial: '已排定',
    steps: { 已排定: { 已取消: teaching } },
  },
  attendance: {
    name: '到校與課堂考勤',
    writers: teaching,
    fields: { 日期: 'date', 類別: '到校|課堂', 課程或時段: 'text', 出勤: '出席|遲到|缺席|請假' },
    initial: '已登記',
    steps: { 已登記: { 已作廢: teaching } },
  },
  homework: {
    name: '作業',
    writers: teaching,
    fields: { 科目: 'text', 題目: 'text', 要求: 'textarea', 截止: 'datetime-local' },
    initial: '待提交',
    steps: { 待提交: { 已提交: ['Student'] }, 已提交: { 已批閱: teaching, 待提交: teaching } },
  },
  notice: {
    name: '校園公告',
    global: true,
    writers: ['Admin', 'Principal'],
    fields: {
      渠道: '全校|週報|LED|午間廣播',
      標題: 'text',
      內容: 'textarea',
      開始: 'datetime-local',
      結束: 'datetime-local',
    },
    initial: '已發布',
    steps: { 已發布: { 已撤下: ['Admin', 'Principal'] } },
  },
  transcript: {
    name: '成績單申請',
    writers: ['Student'],
    readers: service,
    fields: { 學期: 'text', 語言: '中文|英文|雙語', 用途: 'text' },
    initial: '待審核',
    steps: { 待審核: { 可領取: office, 已拒絕: office }, 可領取: { 已領取: office } },
  },
  tuition: {
    name: '學費',
    writers: office,
    readers: service,
    fields: { 項目: 'text', 金額: 'amount', 幣別: 'CNY|HKD|USD|SGD|TWD', 到期: 'date' },
    initial: '待繳費',
    steps: {
      待繳費: { 待核帳: family, 已結清: office },
      待核帳: { 已結清: office, 待繳費: office },
    },
  },
  uniform: { ...order, name: '校服訂購', fields: { 款式: 'text', 尺碼: 'text', 數量: 'number' } },
  cafe: {
    ...order,
    name: '咖啡廳預訂',
    fields: { 餐飲: 'text', 數量: 'number', 取餐: 'datetime-local' },
  },
  ledger: {
    name: '校園卡收支',
    writers: office,
    readers: service,
    fields: { 類別: '充值|飲水|咖啡廳', 金額: 'amount', 交易編號: 'text' },
    initial: '已記帳',
    steps: { 已記帳: { 已作廢: office } },
  },
  card: {
    ...order,
    name: '校園卡服務',
    fields: { 服務: '新辦|補辦|掛失|飲水|咖啡廳', 說明: 'text' },
  },
  study: {
    name: '單字與自習',
    writers: ['Student', 'Teacher'],
    fields: { 單字: 'text', 釋義: 'text', 例句: 'textarea' },
    initial: '待複習',
    steps: { 待複習: { 已掌握: ['Student'] }, 已掌握: { 待複習: ['Student'] } },
  },
  corner: {
    name: '教師交流區',
    global: true,
    readers: ['Admin', 'Teacher', 'Principal', 'Coordinator'],
    writers: ['Admin', 'Teacher', 'Principal', 'Coordinator'],
    fields: { 主題: 'text', 內容: 'textarea' },
    initial: '討論中',
    steps: { 討論中: { 討論中: ['Admin', 'Teacher', 'Principal', 'Coordinator'], 已結束: office } },
  },
};
