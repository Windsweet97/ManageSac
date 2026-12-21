import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoId } from 'shared';
import { IdentitySwitch } from './IdentitySwitch';
import { IdentityPicker } from './IdentityPicker';
import { useAuthStore } from '@/store/auth';

const { post, replace } = vi.hoisted(() => ({ post: vi.fn(), replace: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { post } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

beforeEach(() => {
  post.mockReset();
  replace.mockClear();
  useAuthStore.getState().clear();
});

describe('示例身份选择', () => {
  it('按角色登录后跳转到该身份的工作入口', async () => {
    post.mockResolvedValue({
      data: {
        user: { id: demoId(9), role: 'SecurityGuard' },
        accessToken: 'demo-session',
        expiresIn: 3600,
      },
    });
    render(<IdentityPicker />);
    fireEvent.click(screen.getByRole('radio', { name: '门岗' }));
    fireEvent.click(screen.getByRole('button', { name: '一键登录' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/takeout/gate'));
    expect(post).toHaveBeenCalledWith('/auth/dev-login', { role: 'SecurityGuard' });
    expect(useAuthStore.getState().user?.id).toBe(demoId(9));
  });

  it('顶栏按用户编号切换，失败时保留原会话', async () => {
    const user = { id: demoId(4), role: 'Teacher' as const, email: 'demo-04@example.invalid' };
    useAuthStore.getState().signIn({ user, accessToken: 'demo-session', expiresIn: 3600 });
    post.mockRejectedValue(new Error('暂时离线'));
    render(<IdentitySwitch />);
    fireEvent.change(screen.getByLabelText('切换身份'), { target: { value: demoId(5) } });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/auth/dev-login', { userId: demoId(5) });
    expect(useAuthStore.getState().user).toEqual(user);
    expect(replace).not.toHaveBeenCalled();
  });

  it('切换请求返回前已退出，旧响应不会恢复登录', async () => {
    const user = { id: demoId(4), role: 'Teacher' as const, email: 'teacher@example.invalid' };
    useAuthStore.getState().signIn({ user, accessToken: 'A', expiresIn: 3600 });
    post.mockResolvedValue({
      data: { user: { ...user, id: demoId(5) }, accessToken: 'B', expiresIn: 3600 },
    });
    render(<IdentitySwitch />);
    fireEvent.change(screen.getByLabelText('切换身份'), { target: { value: demoId(5) } });
    await act(async () => {
      useAuthStore.getState().clear();
    });
    expect(useAuthStore.getState().user).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });
});
