import clsx from 'clsx';

export function TakeoutAvatar({ name, large = false }: { name: string; large?: boolean }) {
  const display = name.trim();
  // 演示账号用区分身份的字母，普通姓名取首字符。无需加载头像图片。
  const initial =
    /^示例学生 ([A-Z])(?:（|$)/.exec(display)?.[1] ?? Array.from(display)[0]?.toUpperCase() ?? '？';
  return (
    <span
      aria-hidden
      className={clsx(
        'grid shrink-0 place-items-center rounded-full bg-neutral-100 font-medium text-neutral-700',
        large ? 'h-12 w-12 text-lg' : 'h-9 w-9 text-sm',
      )}
    >
      {initial}
    </span>
  );
}
