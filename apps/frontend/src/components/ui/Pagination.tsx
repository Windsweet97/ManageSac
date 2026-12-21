import { useTranslation } from '@/lib/language';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { Button } from './Button';

interface PaginationProps {
  page: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, total, size, onChange }: PaginationProps) {
  const t = useTranslation();

  const pages = Math.ceil(total / size);
  if (pages <= 1) return null;
  return (
    <nav
      aria-label={t('分页')}
      className="flex flex-wrap items-center justify-between gap-2 pt-4 text-sm"
    >
      <span className="text-muted">
        {(page - 1) * size + 1}–{Math.min(page * size, total)} / {total} {t('人')}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-label={t('上一页')}
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <IconChevronLeft size={18} aria-hidden />
        </Button>
        <span aria-live="polite" className="px-2">
          {page} / {pages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          aria-label={t('下一页')}
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          <IconChevronRight size={18} aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
