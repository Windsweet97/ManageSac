export const weeklySections = [
  '通知',
  '推薦',
  '方法分享',
  '群星閃耀時',
  '宿舍管理',
  '初中電子報',
  '高中電子報',
  '校園電台',
] as const;
export interface SchoolNotice {
  id: string;
  title: string;
  summary: string;
  startsAt: string;
  endsAt: string;
  reportUrl?: string;
  sections: { title: string; url: string }[];
}
export interface NoticeFeed {
  version: 1;
  timeZone: string;
  items: SchoolNotice[];
}
