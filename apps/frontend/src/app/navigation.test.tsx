import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoId, type Overview } from 'shared';
import { useAuthStore, type Role } from '@/store/auth';
import { showToast } from '@/components/ui/Toast';
import { Pagination } from '@/components/ui/Pagination';
import Home from './page';
import Login from './login/page';
import Main from './(main)/layout';
import Workspace from './(main)/workspace/page';
import Template from './(main)/_template/page';

const { get, replace, path, news } = vi.hoisted(() => ({
  get: vi.fn(),
  news: vi.fn(),
  replace: vi.fn(),
  path: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), usePathname: path }));
vi.mock('@/lib/api', () => ({
  api: {
    get: (url: string, ...args: unknown[]) =>
      url === '/campus/calendar'
        ? Promise.resolve({ data: null })
        : url === '/campus/announcements'
          ? news(url, ...args)
          : get(url, ...args),
  },
}));

const overview: Overview = {
  date: '2026-09-05',
  timeZone: 'Asia/Singapore',
  currentMeal: 'LUNCH',
  meals: [
    { meal: 'BREAKFAST', pending: 0, confirmed: 0 },
    { meal: 'LUNCH', pending: 2, confirmed: 1 },
    { meal: 'DINNER', pending: 3, confirmed: 0 },
  ],
};
function signIn(role: Role = 'Teacher', assigned = true) {
  useAuthStore.getState().signIn({
    user: {
      id: demoId(4),
      fullName: '示例用户',
      email: 'demo@example.invalid',
      role,
      isHomeroomTeacher: assigned,
    },
    accessToken: 'session',
    expiresIn: 3600,
  });
}

beforeEach(() => {
  useAuthStore.getState().clear();
  replace.mockReset();
  path.mockReturnValue('/workspace');
  news.mockReset().mockResolvedValue({ data: { items: [] } });
  get.mockReset().mockResolvedValue({ data: overview });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  useAuthStore.getState().clear();
});

describe('入口、导航与工作台', () => {
  it.each([
    ['Teacher', '/workspace'],
    ['SecurityGuard', '/takeout/gate'],
  ] as const)('%s 从首页进入对应页面', (role, expected) => {
    signIn(role);
    render(<Home />);
    expect(replace).toHaveBeenCalledWith(expected);
  });
  it('退出或过期即隐藏原页面，返回登录', () => {
    vi.useFakeTimers();
    signIn();
    render(<Main>私有内容</Main>);
    expect(screen.getByText('私有内容')).toBeVisible();
    act(() => vi.advanceTimersByTime(3600_000));
    expect(screen.queryByText('私有内容')).toBeNull();
    expect(replace).toHaveBeenCalledWith('/login');
  });
  it('无会话默认进入登录，包含八种角色与虚构数据说明', () => {
    const page = render(<Home />);
    expect(replace).toHaveBeenCalledWith('/login');
    page.rerender(<Login />);
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    expect(screen.getByText(/均为虚构数据/)).toBeVisible();
  });
  it('门岗即使输入管理地址也会被引导到领取名单', () => {
    signIn('SecurityGuard', false);
    path.mockReturnValue('/takeout');
    render(<Main>管理页</Main>);
    expect(replace).toHaveBeenCalledWith('/takeout/gate');
    expect(screen.queryByText('管理页')).toBeNull();
  });
  it('班主任工作台显示比例、当前餐次与准确链接，刷新只读取汇总', async () => {
    signIn();
    render(
      <Main>
        <Workspace />
      </Main>,
    );
    const lunch = await screen.findByRole('link', { name: /午餐/ });
    expect(lunch).toHaveAttribute('href', '/takeout?view=today&meal=LUNCH');
    expect(lunch).toHaveTextContent('33%');
    expect(lunch).toHaveTextContent('当前');
    expect(screen.getByRole('link', { name: /早餐/ })).toHaveTextContent('—');
    expect(screen.getByRole('link', { name: '管理学生规则' })).toHaveAttribute('href', '/takeout');
    expect(screen.getByRole('link', { name: '外卖管理' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await screen.findByText('33%');
    expect(get.mock.calls.map(([url]) => url)).toEqual(['/takeout/overview', '/takeout/overview']);
    fireEvent.click(screen.getByRole('button', { name: '退出登录' }));
    expect(replace).toHaveBeenCalledWith('/login');
  });
  it.each(['Student', 'Parent', 'DormManager', 'Teacher'] as const)(
    '%s 无在管班级时不获取领取统计',
    (role) => {
      signIn(role, false);
      render(
        <Main>
          <Workspace />
        </Main>,
      );
      expect(screen.getByText('校園工作台')).toBeVisible();
      expect(screen.queryByRole('link', { name: '外卖管理' })).toBeNull();
      expect(get).not.toHaveBeenCalled();
    },
  );
  it('统计失败后可重试，范围失效后隐藏原始内容', async () => {
    signIn('Coordinator', false);
    get
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockRejectedValueOnce({ response: { status: 403 } });
    render(
      <Main>
        <Workspace />
      </Main>,
    );
    fireEvent.click(await screen.findByRole('button', { name: '重新加载' }));
    expect(await screen.findByText('无访问权限')).toBeVisible();
    expect(screen.queryByText('今日外卖领取')).toBeNull();
  });
  it('未登记的直达路由被拒绝，不渲染子组件', () => {
    signIn('Parent', false);
    path.mockReturnValue('/takeout');
    render(
      <Main>
        <Workspace />
      </Main>,
    );
    expect(screen.getByRole('heading', { name: '无访问权限' })).toBeVisible();
    expect(get).not.toHaveBeenCalled();
  });
  it('名册模板请求受保护的学生投影', async () => {
    get.mockResolvedValueOnce({ data: [{ id: demoId(11), fullName: '示例学生 A' }] });
    render(<Template />);
    expect(await screen.findByText('示例学生 A')).toBeVisible();
    expect(get.mock.calls[0][0]).toBe('/template/students');
  });
});

describe('反馈与分页', () => {
  it('只保留最新三条提示，可关闭，会自动清理', () => {
    vi.useFakeTimers();
    signIn();
    render(<Main>名单</Main>);
    act(() => {
      for (const item of ['一', '二', '三', '四']) showToast('提示' + item, 'success');
    });
    expect(screen.queryByText('提示一')).toBeNull();
    const close = screen.getAllByRole('button', { name: '关闭提示' });
    expect(close).toHaveLength(3);
    fireEvent.click(close[0]);
    expect(screen.queryByText('提示二')).toBeNull();
    act(() => vi.advanceTimersByTime(3500));
    expect(screen.queryAllByRole('button', { name: '关闭提示' })).toHaveLength(0);
  });
  it('分页只允许选择范围内的页码', () => {
    const move = vi.fn();
    const list = render(<Pagination page={1} total={31} size={30} onChange={move} />);
    const nav = within(screen.getByRole('navigation', { name: '分页' }));
    expect(nav.getByLabelText('上一页')).toBeDisabled();
    fireEvent.click(nav.getByLabelText('下一页'));
    expect(move).toHaveBeenCalledWith(2);
    list.rerender(<Pagination page={2} total={31} size={30} onChange={move} />);
    expect(nav.getByText('31–31 / 31 人')).toBeVisible();
    expect(nav.getByLabelText('下一页')).toBeDisabled();
    fireEvent.click(nav.getByLabelText('上一页'));
    expect(move).toHaveBeenLastCalledWith(1);
  });
});

it('shows the latest bulletin to students without reading takeout data', async () => {
  signIn('Student', false);
  news.mockResolvedValue({
    data: {
      items: [
        {
          id: '1',
          title: 'Week 18',
          summary: 'School updates',
          startsAt: '2026-12-14T08:00',
          reportUrl: 'https://school.feishu.cn/wiki/week18',
          sections: [{ title: '通知', url: 'https://school.feishu.cn/wiki/week18#news' }],
        },
      ],
    },
  });
  render(<Workspace />);
  expect(await screen.findByRole('link', { name: '通知' })).toHaveAttribute(
    'href',
    'https://school.feishu.cn/wiki/week18#news',
  );
  expect(screen.queryByText('管理公告')).toBeNull();
  expect(get).not.toHaveBeenCalled();
});
