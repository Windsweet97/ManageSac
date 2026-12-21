import { useTranslation } from '@/lib/language';
import { IconInbox } from '@tabler/icons-react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  const t = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-4 text-muted" aria-hidden>
        {icon ?? <IconInbox size={32} />}
      </div>
      <h2 className="text-base font-medium">{t(title)}</h2>
      {description && (
        <p className="mt-2 max-w-sm text-sm leading-6 text-muted">{t(description)}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
