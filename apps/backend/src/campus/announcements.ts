import { BadRequestException } from '@nestjs/common';
import { weeklySections, type SchoolNotice } from 'shared';
type Fields = Record<string, string>;
export function validateNotice(data: Fields, input: Fields, time: string) {
  if (data.結束 <= time) throw new BadRequestException('時段已結束');
  if (data.渠道 !== '週報') return;
  const raw = input.週報連結;
  if (
    typeof raw !== 'string' ||
    !/^https:\/\/(?:[a-z0-9-]+\.)*(?:feishu\.cn|larksuite\.com)\/(?:wiki|docx)\/[a-zA-Z0-9_-]{5,128}(?:[?#][^\s]*)?$/.test(
      raw,
    ) ||
    raw.length > 1024
  )
    throw new BadRequestException('請填寫有效的飛書或 Lark 文件連結');
  const url = new URL(raw);
  data.週報連結 = url.origin + url.pathname;
  for (const section of weeklySections) {
    const anchor = input[section];
    if (anchor === undefined || anchor === '') continue;
    if (typeof anchor !== 'string' || !/^#?[a-zA-Z0-9_-]{1,120}$/.test(anchor))
      throw new BadRequestException('欄目錨點格式錯誤');
    data[section] = anchor.replace(/^#/, '');
  }
}
export function publicNotice(id: string, d: Fields): SchoolNotice {
  return {
    id,
    title: d.標題,
    summary: d.內容,
    startsAt: d.開始,
    endsAt: d.結束,
    reportUrl: d.週報連結,
    sections: weeklySections
      .filter((section) => d.週報連結 && d[section])
      .map((title) => ({ title, url: d.週報連結 + '#' + d[title] })),
  };
}
