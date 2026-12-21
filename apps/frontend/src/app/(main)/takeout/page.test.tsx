import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore, type Role } from '@/store/auth';
import TakeoutPage from './page';
import type { Permission, Student } from 'shared';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(location.search) }));
const { getMock, postMock } = vi.hoisted(() => ({ getMock: vi.fn(), postMock: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  api: { get: getMock, post: postMock },
}));
vi.mock('@/components/ui/Toast', () => ({ showToast: vi.fn() }));
const rule: Permission = {
  id: 'rule-1',
  studentId: 'student-1',
  type: 'WEEKLY',
  startDate: '2026-11-18',
  endDate: '2027-08-31',
  weekdays: ['TUESDAY', 'THURSDAY'],
  meals: ['LUNCH', 'DINNER'],
  status: 'ACTIVE',
  note: '家长已确认',
  createdAt: '2026-11-18T00:00:00Z',
  revokedAt: null,
};
const roster: Student[] = [
  {
    studentId: 'student-1',
    studentName: '示例学生 A',
    manageable: true,
    homeroomClassName: '示例一班',
    permissions: [rule],
  },
  {
    studentId: 'student-2',
    studentName: '示例学生 B',
    manageable: false,
    homeroomClassName: '示例二班',
    permissions: [],
  },
];
function identity(role: Role) {
  useAuthStore.setState({
    user: { id: 'actor', email: 'actor@example.invalid', role },
    accessToken: 'token',
  });
}
function defaultGet(students = roster) {
  getMock.mockImplementation((path: string) => {
    if (path.startsWith('/takeout/roster')) {
      const params = new URL(path, 'http://localhost').searchParams;
      const term = params.get('search')?.toLowerCase() ?? '';
      const items = students
        .filter((row) => row.studentName.toLowerCase().includes(term))
        .map((row) => ({
          ...row,
          homeroomClassId: row.homeroomClassName,
          activeCount: row.permissions.length,
          revokedCount: 0,
          permissions: row.permissions.map((item) => ({ ...item, createdByName: '示例教师 A' })),
        }));
      return Promise.resolve({
        data: {
          date: '2026-11-18',
          timeZone: 'Asia/Singapore',
          page: 1,
          classes: [
            { id: '1', name: '示例一班' },
            { id: '2', name: '示例二班' },
          ],
          total: items.length,
          students: items,
          canManage: students.some((row) => row.manageable),
          targets: items.filter((row) => row.manageable),
        },
      });
    }
    if (path === '/takeout/today')
      return Promise.resolve({
        data: {
          date: '2026-11-18',
          timeZone: 'Asia/Singapore',
          meal: 'LUNCH',
          pending: [{ ...roster[0], status: 'PENDING' }],
          confirmed: [
            {
              ...roster[1],
              status: 'CONFIRMED',
              confirmedAt: '2026-11-18T04:25:00Z',
              confirmedByName: '示例门岗',
            },
          ],
        },
      });
    if (path === '/takeout/academic-years')
      return Promise.resolve({
        data: [
          {
            id: 'year',
            isActive: true,
            status: 'ACTIVE',
            startDate: '2026-09-01T00:00:00Z',
            endDate: '2027-08-31T00:00:00Z',
          },
        ],
      });
    return Promise.reject(new Error('未预期的请求'));
  });
}
async function openForm() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: '为示例学生 A设置外卖权限' }));
  const dialog = screen.getByRole('dialog', { name: '设置外卖权限' });
  await within(dialog).findByText(/学年结束日：2027-08-31/);
  return { user, dialog };
}
beforeEach(() => {
  window.history.replaceState(null, '', '/takeout');
  vi.restoreAllMocks();
  getMock.mockReset();
  postMock.mockReset();
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value() {
      this.setAttribute('open', '');
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value() {
      this.removeAttribute('open');
    },
  });
  identity('Teacher');
  defaultGet();
  postMock.mockResolvedValue({ data: {} });
});
describe('外卖名单、范围与设置', () => {
  it('按班分组并展示创建人姓名，manageable=false 无勾选或操作', async () => {
    render(<TakeoutPage />);
    expect(await screen.findByRole('heading', { name: /示例一班/ })).toBeInTheDocument();
    expect(screen.getByText('创建人：示例教师 A')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: '示例学生 A' })).toHaveTextContent(
      '每周二、四 · 午餐/晚餐 · 至 2027-08-31',
    );
    expect(
      within(screen.getByRole('article', { name: '示例学生 B' })).queryByRole('checkbox'),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('article', { name: '示例学生 B' })).queryByRole('button'),
    ).not.toBeInTheDocument();
  });
  it('只展开目标学生的其余规则，撤销历史独立按需读取', async () => {
    const recent = { ...rule, id: 'rule-2', note: '新规则' };
    const older = { ...rule, id: 'rule-3', note: '早期规则' };
    const removed = {
      ...rule,
      id: 'rule-4',
      status: 'REVOKED',
      note: '已撤销',
      revokedByName: '示例教师 A',
    };
    getMock
      .mockResolvedValueOnce({
        data: {
          page: 1,
          date: '2026-11-18',
          timeZone: 'Asia/Singapore',
          total: 1,
          classes: [],
          canManage: true,
          targets: [roster[0]],
          students: [
            {
              ...roster[0],
              homeroomClassId: 'class-one',
              permissions: [recent, rule],
              activeCount: 3,
              revokedCount: 1,
            },
          ],
        },
      })
      .mockResolvedValueOnce({ data: [recent, rule, older] })
      .mockResolvedValueOnce({ data: [removed] });
    render(<TakeoutPage />);
    const more = await screen.findByRole('button', { name: '再看 1 条规则' });
    expect(getMock).toHaveBeenCalledOnce();
    fireEvent.click(more);
    expect(await screen.findByText('备注：早期规则')).toBeInTheDocument();
    expect(getMock.mock.calls[1][0]).toBe('/takeout/permissions?status=ACTIVE&studentId=student-1');
    fireEvent.click(screen.getByRole('button', { name: '收起规则' }));
    expect(screen.queryByText('备注：早期规则')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /已撤销规则/ }));
    expect(await screen.findByText('备注：已撤销')).toBeInTheDocument();
    expect(getMock.mock.calls[2][0]).toBe(
      '/takeout/permissions?status=REVOKED&studentId=student-1',
    );
    expect(getMock).toHaveBeenCalledTimes(3);
  });

  it('中文输入法选字期间保留原名单，确认后才按完整姓名筛选', async () => {
    render(<TakeoutPage />);
    const selected = await screen.findByRole('checkbox', { name: '选择示例学生 A' });
    fireEvent.click(selected);
    const search = screen.getByLabelText('搜索学生');
    fireEvent.compositionStart(search);
    fireEvent.change(search, { target: { value: 'xue' } });
    expect(search).toHaveValue('xue');
    expect(selected).toBeChecked();
    expect(getMock).toHaveBeenCalledOnce();
    fireEvent.change(search, { target: { value: '学生 B' } });
    fireEvent.compositionEnd(search);
    expect(await screen.findByRole('article', { name: '示例学生 B' })).toBeVisible();
    expect(screen.queryByRole('article', { name: '示例学生 A' })).not.toBeInTheDocument();
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('输入新筛选立即清空选择，合并连续输入，并取消未结束的旧请求', async () => {
    render(<TakeoutPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: '选择示例学生 A' }));
    const search = screen.getByLabelText('搜索学生');
    getMock.mockImplementationOnce(() => new Promise(() => undefined));
    fireEvent.change(search, { target: { value: '学' } });
    fireEvent.change(search, { target: { value: '学生 A' } });
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    expect(getMock.mock.calls[1][0]).toBe('/takeout/roster?search=%E5%AD%A6%E7%94%9F+A');
    const previous = getMock.mock.calls[1][1].signal;
    fireEvent.change(search, { target: { value: 'B' } });
    expect(previous.aborted).toBe(true);
    expect(await screen.findByRole('article', { name: '示例学生 B' })).toBeVisible();
    expect(screen.getByRole('button', { name: '设置外卖权限' })).toBeDisabled();
    expect(getMock).toHaveBeenCalledTimes(3);
  });

  it.each(['Admin', 'Principal', 'Coordinator'] as Role[])(
    '%s 只读视图不提供写入入口',
    async (role) => {
      identity(role);
      defaultGet(roster.map((student) => ({ ...student, manageable: false })));
      render(<TakeoutPage />);
      expect(await screen.findByText(/当前为只读视图/)).toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /设置|撤销/ })).not.toBeInTheDocument();
    },
  );
  it.each(['Admin', 'Principal', 'Coordinator'] as Role[])(
    '%s 兼任班主任仍只可管理 manageable 学生',
    async (role) => {
      identity(role);
      render(<TakeoutPage />);
      expect(
        await screen.findByRole('button', { name: '为示例学生 A设置外卖权限' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: '为示例学生 B设置外卖权限' }),
      ).not.toBeInTheDocument();
    },
  );
  it('批量只提交当前可管理学生，每次新提交生成独立幂等键', async () => {
    render(<TakeoutPage />);
    const user = userEvent.setup();
    const keys: string[] = [];
    for (let index = 0; index < 2; index++) {
      await user.click(await screen.findByRole('checkbox', { name: '选择当前筛选内可管理学生' }));
      await user.click(screen.getByRole('button', { name: /^设置外卖权限$/ }));
      const dialog = screen.getByRole('dialog');
      await within(dialog).findByText(/学年结束日/);
      await user.click(within(dialog).getByLabelText('午餐'));
      await user.click(within(dialog).getByRole('button', { name: '确认设置' }));
      await waitFor(() => expect(postMock).toHaveBeenCalledTimes(index + 1));
      keys.push(postMock.mock.calls[index][2].headers['Idempotency-Key']);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }
    expect(keys[0]).not.toBe(keys[1]);
    expect(postMock.mock.calls[0][1]).toEqual({
      studentIds: ['student-1'],
      type: 'SINGLE_DAY',
      startDate: '2026-11-18',
      meals: ['LUNCH'],
    });
  });
  it('必填餐次即时反馈；每周星期不泄漏到其他类型', async () => {
    render(<TakeoutPage />);
    const { user, dialog } = await openForm();
    await user.selectOptions(within(dialog).getByLabelText('规则类型 *'), 'WEEKLY');
    await user.click(within(dialog).getByRole('button', { name: '确认设置' }));
    expect(within(dialog).getByText('必须选择不重复的有效餐次')).toBeInTheDocument();
    expect(within(dialog).getByText('仅每周规则必须选择不重复的有效星期')).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText('星期二'));
    await user.selectOptions(within(dialog).getByLabelText('规则类型 *'), 'LONG_TERM');
    expect(within(dialog).queryByLabelText('星期二')).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('结束日期')).not.toBeInTheDocument();
    await user.click(within(dialog).getByLabelText('晚餐'));
    await user.click(within(dialog).getByRole('button', { name: '确认设置' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0][1]).not.toHaveProperty('weekdays');
    expect(postMock.mock.calls[0][1]).not.toHaveProperty('endDate');
  });
  it('修正后对应错误立即消失，其他未修正错误保留', async () => {
    render(<TakeoutPage />);
    const { user, dialog } = await openForm();
    await user.selectOptions(within(dialog).getByLabelText('规则类型 *'), 'WEEKLY');
    await user.click(within(dialog).getByRole('button', { name: '确认设置' }));
    await user.click(within(dialog).getByLabelText('星期二'));
    expect(
      within(dialog).queryByText('仅每周规则必须选择不重复的有效星期'),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByText('必须选择不重复的有效餐次')).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText('午餐'));
    expect(within(dialog).queryByText('必须选择不重复的有效餐次')).not.toBeInTheDocument();
  });
  it('提交中禁用按钮，连续提交仅有一次请求', async () => {
    postMock.mockReturnValue(new Promise(() => undefined));
    render(<TakeoutPage />);
    const { user, dialog } = await openForm();
    await user.click(within(dialog).getByLabelText('午餐'));
    const submit = within(dialog).getByRole('button', { name: '确认设置' });
    fireEvent.submit(submit.closest('form')!);
    fireEvent.submit(submit.closest('form')!);
    expect(postMock).toHaveBeenCalledTimes(1);
    expect(submit).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: '关闭' })).toBeDisabled();
  });
  it.each([undefined, 503])(
    '写入结果未知（%s）不重发，刷新只读并显式核对才能恢复',
    async (status) => {
      postMock.mockRejectedValue(
        status ? { response: { status, data: { message: '服务暂不可用' } } } : new Error('断网'),
      );
      render(<TakeoutPage />);
      const { user, dialog } = await openForm();
      await user.click(within(dialog).getByLabelText('午餐'));
      await user.click(within(dialog).getByRole('button', { name: '确认设置' }));
      expect(await screen.findByText(/写入结果未知，请刷新核对/)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '为示例学生 A设置外卖权限' })).toBeDisabled();
      await user.click(screen.getByRole('button', { name: '刷新核对' }));
      await user.click(await screen.findByRole('button', { name: '已核对，恢复操作' }));
      expect(postMock).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: '为示例学生 A设置外卖权限' })).toBeEnabled();
    },
  );
  it('后端确定错误原样显示并保留输入', async () => {
    postMock.mockRejectedValue({
      response: { status: 409, data: { message: '当前有效学年未唯一确定' } },
    });
    render(<TakeoutPage />);
    const { user, dialog } = await openForm();
    await user.click(within(dialog).getByLabelText('午餐'));
    await user.click(within(dialog).getByRole('button', { name: '确认设置' }));
    expect(await within(dialog).findByText('当前有效学年未唯一确定')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('午餐')).toBeChecked();
  });
  it('撤销须二次确认，取消不写入，确认后刷新', async () => {
    render(<TakeoutPage />);
    const user = userEvent.setup();
    const open = await screen.findByRole('button', { name: /撤销示例学生 A/ });
    await user.click(open);
    expect(postMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '取消' }));
    expect(postMock).not.toHaveBeenCalled();
    await user.click(open);
    await user.click(screen.getByRole('button', { name: '确认撤销' }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        '/takeout/permissions/rule-1/revoke',
        {},
        { headers: { 'Idempotency-Key': expect.stringMatching(/^[0-9a-f-]{36}$/i) } },
      ),
    );
    await waitFor(() =>
      expect(getMock.mock.calls.filter(([url]) => url === '/takeout/roster')).toHaveLength(2),
    );
  });
  it('撤销未知结果同样暂停写操作且不自动重发', async () => {
    postMock.mockRejectedValue(new Error('断网'));
    render(<TakeoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /撤销示例学生 A/ }));
    await user.click(screen.getByRole('button', { name: '确认撤销' }));
    expect(await screen.findByText(/写入结果未知/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /撤销示例学生 A/ })).toBeDisabled();
    expect(postMock).toHaveBeenCalledTimes(1);
  });
  it('今日领取为只读分组，显示学校确认时间与确认人', async () => {
    const { rerender } = render(<TakeoutPage />);
    const user = userEvent.setup();
    await screen.findByText('示例学生 A');
    await user.click(screen.getByRole('tab', { name: '今日领取' }));
    expect(location.search).toBe('?view=today');
    rerender(<TakeoutPage />);
    expect(await screen.findByRole('region', { name: '待领取' })).toHaveTextContent('待领取 1');
    expect(screen.getByRole('region', { name: '已领取' })).toHaveTextContent(
      '12:25 · 确认人：示例门岗',
    );
    expect(screen.queryByRole('button', { name: /确认领取|撤销领取/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '晚餐' }));
    expect(location.search).toBe('?view=today&meal=DINNER');
    rerender(<TakeoutPage />);
    await waitFor(() =>
      expect(getMock).toHaveBeenCalledWith('/takeout/today', {
        params: { meal: 'DINNER' },
        signal: expect.any(AbortSignal),
      }),
    );
  });
  it('初始加载显示骨架，空名单说明当前没有负责的行政班', async () => {
    defaultGet([]);
    render(<TakeoutPage />);
    expect(screen.getByLabelText('正在加载外卖名单')).toBeInTheDocument();
    expect(await screen.findByText('当前没有负责的行政班')).toBeInTheDocument();
  });
  it.each(['Student', 'Parent', 'DormManager', 'SecurityGuard'] as Role[])(
    '%s 直接访问无权限且不发外卖请求',
    (role) => {
      identity(role);
      render(<TakeoutPage />);
      expect(screen.getByText('无访问权限')).toBeInTheDocument();
      expect(getMock).not.toHaveBeenCalled();
    },
  );
  it.each([403, 500])('后端 %s 正确显示无权限或错误并清除数据', async (status) => {
    getMock.mockRejectedValue({
      response: {
        status,
        data: { message: '读取失败' },
        headers: { 'x-request-id': 'req-takeout' },
      },
    });
    render(<TakeoutPage />);
    expect(await screen.findByText(status === 403 ? '无访问权限' : '读取失败')).toBeInTheDocument();
    expect(screen.queryByText('示例学生 A')).not.toBeInTheDocument();
    if (status === 500) expect(screen.getByText('错误代码：req-takeout')).toBeInTheDocument();
  });
  it('筛选无结果可清除筛选恢复名单', async () => {
    render(<TakeoutPage />);
    const user = userEvent.setup();
    await screen.findByText('示例学生 A');
    await user.type(screen.getByLabelText('搜索学生'), '不存在');
    expect(await screen.findByText('没有匹配的学生')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '清除筛选' }));
    expect(await screen.findByText('示例学生 A')).toBeInTheDocument();
  });
});
