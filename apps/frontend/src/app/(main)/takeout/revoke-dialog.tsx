import { demoName, useTranslation } from '@/lib/language';
import { useState } from 'react';
import type { Permission, StudentIdentity } from 'shared';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogFooter } from '@/components/ui/Dialog';
import { useCommand } from '@/lib/use-command';
import type { WriteCallbacks } from './permission-form';
import { ruleSummary } from './takeout';

interface RevokeProps extends WriteCallbacks {
  rule: Permission;
  student: StudentIdentity;
}

export function RevokeDialog({
  rule,
  student,
  onClose,
  onSuccess,
  onUnknown,
  onForbidden,
}: RevokeProps) {
  const t = useTranslation();

  const { submit, busy } = useCommand();
  const [error, setError] = useState('');
  async function revoke() {
    if (!navigator.onLine) return setError('当前离线，未提交撤销。请联网后重试。');
    const result = await submit('/takeout/permissions/' + rule.id + '/revoke', {});
    if (!result) return;
    if (result.kind === 'ok') return onSuccess();
    if (result.kind === 'unknown') return onUnknown(result.error.message);
    if (result.error.status === 403) return onForbidden();
    setError(result.error.message);
  }
  return (
    <Dialog title={t('撤销外卖规则')} busy={busy} onClose={onClose}>
      <div className="space-y-4 p-6 text-sm leading-6">
        <p>
          {t('确定撤销')} <strong>{demoName(student.studentName, t)}</strong> {t('的这条规则吗？')}
        </p>
        <p className="rounded-lg bg-neutral-100 p-4">{t(ruleSummary(rule))}</p>
        <p className="text-muted">{t('撤销后不再按此规则放行，已确认的领取记录会保留。')}</p>
        {error && (
          <p role="alert" className="break-words text-danger">
            {t(error)}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          {t('取消')}
        </Button>
        <Button variant="danger" loading={busy} onClick={revoke}>
          {t('确认撤销')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
