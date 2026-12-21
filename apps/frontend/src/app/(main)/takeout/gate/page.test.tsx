import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore, type Role } from '@/store/auth';
import TakeoutGatePage from './page';
import type { Meal, Pickup, Today } from 'shared';
const { getMock, postMock } = vi.hoisted(() => ({ getMock: vi.fn(), postMock: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { get: getMock, post: postMock } }));
const pending: Pickup = {
  studentId: 'student-1',
  studentName: '示例学生 A（Demo A）',
  homeroomClassName: '示例一班',
  meal: 'LUNCH',
  status: 'PENDING',
  confirmedAt: null,
  confirmedByName: null,
};
const picked: Pickup = {
  ...pending,
  studentId: 'student-2',
  studentName: '示例学生 B',
  status: 'CONFIRMED',
  pickupId: 'pickup-2',
  confirmedAt: '2026-11-18T04:25:00Z',
  confirmedByName: '示例门岗',
};
let data: Today;
function identity(role: Role = 'SecurityGuard') {
  useAuthStore.setState({
    user: { id: 'guard', email: 'guard@example.invalid', role },
    accessToken: 'token',
  });
}
function read() {
  getMock.mockImplementation(async (_url: string, config: { params: { meal: Meal } }) => ({
    data: { ...data, meal: config.params.meal ?? data.meal },
  }));
}
async function ready() {
  render(<TakeoutGatePage />);
  await screen.findByRole('button', { name: '确认示例学生 A（Demo A）领取' });
}
async function openConfirm() {
  await ready();
  fireEvent.click(screen.getByRole('button', { name: '确认示例学生 A（Demo A）领取' }));
}
async function submit(name = '确认领取') {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}
function offline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: !value });
}
function hidden(value: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value });
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-18T04:00:00Z'));
  getMock.mockReset();
  postMock.mockReset();
  offline(false);
  hidden(false);
  identity();
  data = {
    date: '2026-11-18',
    timeZone: 'Asia/Singapore',
    meal: 'LUNCH',
    pending: [pending],
    confirmed: [picked],
  };
  read();
  postMock.mockImplementation(async (url: string) => {
    if (url.endsWith('/void'))
      data = {
        ...data,
        pending: [...data.pending, { ...picked, status: 'PENDING' }],
        confirmed: [],
      };
    else
      data = {
        ...data,
        pending: [],
        confirmed: [
          {
            ...pending,
            status: 'CONFIRMED',
            pickupId: 'pickup-1',
            confirmedAt: '2026-11-18T04:00:00Z',
            confirmedByName: '当前保安',
          },
          picked,
        ],
      };
    return { data: url.endsWith('/void') ? { status: 'VOIDED' } : data.confirmed[0] };
  });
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
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  offline(false);
  hidden(false);
});

describe('门岗名单与餐次', () => {
  it('渲染标题、数量、大卡片和姓名占位，已领取显示学校时间与确认人', async () => {
    await ready();
    expect(screen.getByRole('heading', { name: '外卖领取', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('上次核对 12:00:00')).toBeVisible();
    expect(screen.queryByText(/学校今日日期|每 30 秒自动刷新/)).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '待领取（1）' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: '已领取（1）' })).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: pending.studentName })).toHaveTextContent(
      '示例一班',
    );
    expect(screen.getByText(pending.studentName)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '已领取（1）' }));
    expect(screen.getByRole('article', { name: picked.studentName })).toHaveTextContent('示例一班');
    fireEvent.click(screen.getByRole('button', { name: '撤销示例学生 B确认' }));
    expect(screen.getByText('12:25')).toBeInTheDocument();
    expect(screen.getByText(/确认人：示例门岗/)).toBeInTheDocument();
  });
  it('首次响应的学校时区决定默认餐次，不采用客户端时区', async () => {
    data.timeZone = 'America/Los_Angeles';
    data.meal = 'DINNER';
    data.date = '2026-11-17';
    await ready();
    expect(screen.getByRole('button', { name: '晚餐' })).toHaveAttribute('aria-pressed', 'true');
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(getMock.mock.calls[0][1].params.meal).toBeUndefined();
  });
  it('搜索仅过滤当前 Tab 的姓名，数量与请求不变，可清除', async () => {
    await ready();
    const requests = getMock.mock.calls.length;
    fireEvent.change(screen.getByLabelText('搜索学生姓名'), { target: { value: 'Demo A' } });
    expect(screen.getByRole('article')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '已领取（1）' }));
    expect(screen.getByText('没有匹配的学生')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '清除搜索' }));
    expect(screen.getByRole('article', { name: '示例学生 B' })).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledTimes(requests);
  });
  it('切换餐次立即读取，旧餐次的迟到响应不能覆盖当前名单', async () => {
    await ready();
    let finish: (value: unknown) => void = () => undefined;
    getMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.click(screen.getByRole('button', { name: '早餐' }));
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '晚餐' }));
    await screen.findByRole('article');
    await act(async () => finish({ data: { ...data, meal: 'BREAKFAST', pending: [] } }));
    expect(screen.getByRole('button', { name: '晚餐' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('article')).toBeInTheDocument();
    expect(getMock).toHaveBeenLastCalledWith('/takeout/today', {
      params: { meal: 'DINNER' },
      signal: expect.any(AbortSignal),
    });
  });
  it('空名单有明确空态与数量', async () => {
    data.pending = [];
    render(<TakeoutGatePage />);
    expect(await screen.findByText('当前餐次暂无待领取学生')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '待领取（0）' })).toBeInTheDocument();
  });
  it('头像使用真实姓名首字符，示例账号用字母区分', async () => {
    data.pending.push({ ...pending, studentId: 'other', studentName: '林同学' });
    await ready();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('林')).toBeInTheDocument();
    expect(getMock.mock.calls.every(([path]) => path === '/takeout/today')).toBe(true);
  });
});

describe('门岗确认与撤销', () => {
  it('二次确认可取消，确认发送最小请求体与 UUID，刷新后进入已领取', async () => {
    await openConfirm();
    expect(screen.getByText('确认该学生已经领取外卖吗？')).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '确认示例学生 A（Demo A）领取' }));
    await submit();
    expect(postMock).toHaveBeenCalledWith(
      '/takeout/pickups',
      { studentId: 'student-1', meal: 'LUNCH' },
      {
        headers: {
          'X-School-Date': data.date,
          'Idempotency-Key': expect.stringMatching(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
          ),
        },
      },
    );
    expect(getMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('tab', { name: '已领取（2）' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
  it('撤销也需二次确认，使用 pickupId、空请求体和新幂等键', async () => {
    await openConfirm();
    await submit();
    const firstKey = postMock.mock.calls[0][2].headers['Idempotency-Key'];
    fireEvent.click(screen.getByRole('button', { name: '撤销示例学生 B确认' }));
    expect(screen.getByText('确认撤销该学生今天本餐次的领取确认吗？')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(postMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '撤销示例学生 B确认' }));
    await submit('确认撤销');
    expect(postMock.mock.calls[1][0]).toBe('/takeout/pickups/pickup-2/void');
    expect(postMock.mock.calls[1][1]).toEqual({});
    expect(postMock.mock.calls[1][2].headers['Idempotency-Key']).not.toBe(firstKey);
    expect(screen.getByRole('tab', { name: /待领取/ })).toHaveAttribute('aria-selected', 'true');
  });
  it('重复确认返回已有 CONFIRMED 投影，按后端已领取处理，不报错', async () => {
    postMock.mockImplementationOnce(async () => {
      data = {
        ...data,
        pending: [],
        confirmed: [
          { ...pending, ...picked, studentId: pending.studentId, studentName: pending.studentName },
        ],
      };
      return { data: data.confirmed[0] };
    });
    await openConfirm();
    await submit();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '已领取（1）' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('button', { name: '撤销示例学生 A（Demo A）确认' })).toBeEnabled();
  });
  it('提交中禁用二次确认、关闭、餐次和卡片，连续点击仅请求一次', async () => {
    postMock.mockReturnValue(new Promise(() => undefined));
    await openConfirm();
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: '确认领取' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(postMock).toHaveBeenCalledTimes(1);
    expect(confirm).toBeDisabled();
    expect(screen.getByRole('button', { name: '关闭' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '早餐' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '确认示例学生 A（Demo A）领取' })).toBeDisabled();
  });
  it.each(['确认', '撤销'])('%s 遇到 409 提示并刷新，不自动重试', async (kind) => {
    postMock.mockRejectedValue({ response: { status: 409, data: { message: '并发变化' } } });
    await ready();
    if (kind === '撤销') {
      fireEvent.click(screen.getByRole('tab', { name: '已领取（1）' }));
      fireEvent.click(screen.getByRole('button', { name: '撤销示例学生 B确认' }));
    } else fireEvent.click(screen.getByRole('button', { name: '确认示例学生 A（Demo A）领取' }));
    await submit(kind === '撤销' ? '确认撤销' : '确认领取');
    expect(screen.getByText(/学生已不符合条件或领取状态已变化/)).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledTimes(2);
    expect(postMock).toHaveBeenCalledTimes(1);
  });
  it.each([undefined, 503, 408])(
    '未知写入（%s）自动刷新但不重发，核对前禁用写入',
    async (status) => {
      postMock.mockRejectedValue(
        status ? { response: { status, data: { message: '响应超时' } } } : new Error('网络错误'),
      );
      await openConfirm();
      await submit();
      expect(screen.getByRole('alert')).toHaveTextContent('结果未知，请刷新核对');
      expect(getMock).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('button', { name: '确认示例学生 A（Demo A）领取' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: '刷新核对' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '已核对，恢复操作' })).toBeEnabled(),
      );
      fireEvent.click(screen.getByRole('button', { name: '已核对，恢复操作' }));
      expect(postMock).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: '确认示例学生 A（Demo A）领取' })).toBeEnabled();
    },
  );
  it('撤销未知结果也不假装回到待领取', async () => {
    postMock.mockRejectedValue(new Error('网络错误'));
    await ready();
    fireEvent.click(screen.getByRole('tab', { name: '已领取（1）' }));
    fireEvent.click(screen.getByRole('button', { name: '撤销示例学生 B确认' }));
    await submit('确认撤销');
    expect(screen.getByRole('alert')).toHaveTextContent('结果未知');
    expect(screen.getByRole('button', { name: '撤销示例学生 B确认' })).toBeDisabled();
    expect(postMock).toHaveBeenCalledTimes(1);
  });
  it('写入 403 清空名单并显示无权限', async () => {
    postMock.mockRejectedValue({ response: { status: 403 } });
    await openConfirm();
    await submit();
    expect(screen.getByRole('heading', { name: '无访问权限' })).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
});

describe('离线、权限和轮询', () => {
  it('读取 403 显示无权限，无旧数据', async () => {
    getMock.mockRejectedValue({ response: { status: 403 } });
    render(<TakeoutGatePage />);
    expect(await screen.findByRole('heading', { name: '无访问权限' })).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
  it.each([
    'Admin',
    'Principal',
    'Coordinator',
    'Teacher',
    'Student',
    'Parent',
    'DormManager',
  ] as Role[])('%s 无权限且不请求门岗数据', (role) => {
    identity(role);
    render(<TakeoutGatePage />);
    expect(screen.getByText('无访问权限')).toBeInTheDocument();
    expect(getMock).not.toHaveBeenCalled();
  });
  it('初始离线不请求、不显示空名单成功，恢复网络立即刷新', async () => {
    offline(true);
    render(<TakeoutGatePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('当前离线');
    expect(getMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    offline(false);
    fireEvent(window, new Event('online'));
    expect(await screen.findByRole('article')).toBeInTheDocument();
  });
  it('打开弹窗后断网不发送 POST，并提示未提交', async () => {
    await openConfirm();
    offline(true);
    await submit();
    expect(postMock).not.toHaveBeenCalled();
    expect(screen.getByText(/未提交领取操作/)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
  it('确认前发现学生转班，需要重新核对身份', async () => {
    await openConfirm();
    data = { ...data, pending: [{ ...pending, homeroomClassName: '示例二班' }] };
    await act(async () => {
      fireEvent(document, new Event('visibilitychange'));
    });
    await submit();
    expect(postMock).not.toHaveBeenCalled();
    expect(screen.getByText(/名单已变化/)).toBeVisible();
    expect(screen.getByText('示例二班')).toBeVisible();
  });

  it('弹窗打开后自动刷新发现学生已被领取，确认不会再次提交', async () => {
    await openConfirm();
    data = { ...data, pending: [] };
    await act(async () => fireEvent(document, new Event('visibilitychange')));
    await submit();
    expect(postMock).not.toHaveBeenCalled();
    expect(screen.getByText(/名单已变化/)).toBeInTheDocument();
  });
  it('断线中止未返回的请求，重连后立即读取，不等待上次请求结束', async () => {
    getMock.mockImplementationOnce(() => new Promise(() => undefined));
    render(<TakeoutGatePage />);
    const first = getMock.mock.calls[0][1].signal;
    offline(true);
    fireEvent(window, new Event('offline'));
    expect(first.aborted).toBe(true);
    offline(false);
    fireEvent(window, new Event('online'));
    expect(await screen.findByRole('article')).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledTimes(2);
  });
  it('请求失败清除旧卡片并明确连接失败', async () => {
    await ready();
    getMock.mockRejectedValueOnce(new Error('连接失败'));
    fireEvent.click(screen.getByRole('button', { name: '刷新核对' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('网络请求失败');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
  it('仅同一餐次复用版本，换餐或断网时丢弃旧名单', async () => {
    const lunch = { data, etag: '"lunch"' };
    const dinner = { data: { ...data, meal: 'DINNER' }, etag: '"dinner"' };
    getMock.mockResolvedValueOnce(lunch).mockResolvedValueOnce(lunch).mockResolvedValue(dinner);
    await ready();
    await act(async () => {
      fireEvent(document, new Event('visibilitychange'));
    });
    expect(getMock.mock.calls[1][1].previous).toBe(lunch);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '晚餐' }));
    });
    expect(getMock.mock.calls[2][1].previous).toBeUndefined();
    fireEvent(window, new Event('offline'));
    await act(async () => {
      fireEvent(window, new Event('online'));
    });
    expect(getMock.mock.calls[3][1].previous).toBeUndefined();
  });

  it('约 30 秒刷新当前餐次，隐藏暂停、恢复立即刷新，卸载清理', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T04:00:00Z'));
    const rendered = render(<TakeoutGatePage />);
    await act(async () => undefined);
    expect(getMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(29_999);
    });
    expect(getMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(getMock).toHaveBeenCalledTimes(2);
    hidden(true);
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => {
      vi.advanceTimersByTime(90_000);
    });
    expect(getMock).toHaveBeenCalledTimes(2);
    hidden(false);
    await act(async () => {
      fireEvent(document, new Event('visibilitychange'));
    });
    expect(getMock).toHaveBeenCalledTimes(3);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '晚餐' }));
    });
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(getMock).toHaveBeenLastCalledWith('/takeout/today', {
      params: { meal: 'DINNER' },
      signal: expect.any(AbortSignal),
    });
    const count = getMock.mock.calls.length;
    rendered.unmount();
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(getMock).toHaveBeenCalledTimes(count);
  });
});
