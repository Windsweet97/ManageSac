import { schoolTime, type Meal, type Pickup } from 'shared';
import { Dialog, DialogFooter } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { TakeoutAvatar } from '../takeout-avatar';
import { mealLabel } from '../meal-picker';

export type Tab = 'pending' | 'confirmed';
export interface PickupAction {
  student: Pickup;
  kind: Tab;
  meal: Meal;
  date: string;
  timeZone: string;
}

interface Props {
  action: PickupAction;
  busy: boolean;
  onSubmit: () => void;
  onClose: () => void;
}

export function PickupDialog({ action, busy, onSubmit, onClose }: Props) {
  const { student, kind, date, meal, timeZone } = action;
  const confirming = kind === 'pending';
  return (
    <Dialog title={confirming ? '确认领取' : '撤销确认'} busy={busy} onClose={onClose}>
      <div className="space-y-4 p-6">
        <div className="flex items-center gap-4">
          <TakeoutAvatar name={student.studentName} large />
          <div className="min-w-0 break-words">
            <p className="font-semibold">{student.studentName}</p>
            <p className="mt-1 text-sm text-muted">
              {student.homeroomClassName || '未分班'} · {date} · {mealLabel(meal)}
            </p>
          </div>
        </div>
        {!confirming && (
          <p className="break-words text-sm text-muted">
            确认人：{student.confirmedByName || '未记录'}
            {student.confirmedAt && (
              <>
                {' '}
                ·{' '}
                <time dateTime={student.confirmedAt}>
                  {schoolTime(student.confirmedAt, timeZone)}
                </time>
              </>
            )}
          </p>
        )}
        <p className="text-sm">
          {confirming ? '确认该学生已经领取外卖吗？' : '确认撤销该学生今天本餐次的领取确认吗？'}
        </p>
      </div>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          取消
        </Button>
        <Button variant={confirming ? 'primary' : 'danger'} loading={busy} onClick={onSubmit}>
          {confirming ? '确认领取' : '确认撤销'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
