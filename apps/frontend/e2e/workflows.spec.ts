import { expect, test, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

async function login(page: Page, role = '教师') {
  await page.goto('/login');
  await page.getByText(role, { exact: true }).first().click();
  await page.getByRole('button', { name: '一键登录' }).click();
  await expect(page).toHaveURL(role === '门岗' ? /\/takeout\/gate$/ : /\/workspace$/);
}

async function switchTo(page: Page, label: string) {
  await page.getByLabel('切换身份', { exact: true }).selectOption({ label });
  await expect(page).toHaveURL(label === '示例门岗' ? /\/takeout\/gate$/ : /\/workspace$/);
}

async function roster(page: Page) {
  await page.getByRole('link', { name: '管理学生规则' }).click();
  await expect(page.getByRole('heading', { name: '外卖管理' })).toBeVisible();
}

async function accessible(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
  ).toEqual([]);
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
}

test('教师批量放行，门岗确认，撤销规则后保留领取，再撤销领取', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const reads: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/takeout/') && request.method() === 'GET') reads.push(path);
  });
  await login(page);
  await expect(page.getByText('今日外卖领取')).toBeVisible();
  await roster(page);
  for (const suffix of ['B', 'C']) await page.getByLabel('选择示例学生 ' + suffix).check();
  expect(reads).toEqual(['/api/takeout/overview', '/api/takeout/roster']);
  await page.getByRole('button', { name: '设置外卖权限', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('已选择 2 名学生')).toBeVisible();
  await dialog.getByLabel('午餐').check();
  await dialog.getByLabel('备注').fill('领取流程测试');
  await dialog.getByRole('button', { name: '确认设置' }).click();
  await expect(page.getByText('备注：领取流程测试')).toHaveCount(2);
  await switchTo(page, '示例门岗');
  await page.getByRole('button', { name: '午餐' }).click();
  await page.getByRole('button', { name: '确认示例学生 B领取' }).click();
  await expect(dialog).toContainText('午餐');
  await dialog.getByRole('button', { name: '确认领取' }).click();
  await expect(page.getByRole('button', { name: '撤销示例学生 B确认' })).toBeEnabled();
  await switchTo(page, '示例教师 A');
  await roster(page);
  for (const suffix of ['B', 'C']) {
    const row = page.getByRole('article', { name: '示例学生 ' + suffix });
    await row.getByRole('button', { name: /撤销示例学生/ }).click();
    await dialog.getByRole('button', { name: '确认撤销' }).click();
    await expect(row.getByText('暂无有效规则')).toBeVisible();
    await row.getByRole('button', { name: /已撤销规则/ }).click();
    await expect(row.getByText('备注：领取流程测试').first()).toBeVisible();
  }
  await switchTo(page, '示例门岗');
  await page.getByRole('button', { name: '午餐' }).click();
  await page.getByRole('tab', { name: /已领取/ }).click();
  await page.getByRole('button', { name: '撤销示例学生 B确认' }).click();
  await dialog.getByRole('button', { name: '确认撤销' }).click();
  await expect(page.getByRole('tab', { name: '待领取（2）' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('article', { name: '示例学生 B' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('小屏键盘导航、抽屉尺寸、焦点恢复与退出登录', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await login(page);
  await expect(page.getByText('今日外卖领取')).toBeVisible();
  await noOverflow(page);
  const identity = page.getByText('示例教师 A', { exact: true }).filter({ visible: true }).first();
  await expect(identity).toBeVisible();
  expect(await identity.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await roster(page);
  const open = page.getByRole('button', { name: '为示例学生 A设置外卖权限' });
  await open.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('规则类型 *').selectOption('WEEKLY');
  await expect(drawer).toBeVisible();
  const bounds = await drawer.boundingBox();
  expect(bounds?.y).toBe(0);
  expect(bounds?.height).toBe(640);
  await expect(drawer.getByRole('button', { name: '确认设置' })).toBeInViewport();
  await noOverflow(page);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await page.getByRole('tab', { name: '学生名单' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: '今日领取' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('region', { name: '待领取' })).toBeVisible();
  await noOverflow(page);
  await page.getByLabel('展开导航').click();
  await page.getByRole('button', { name: '退出登录' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/takeout');
  await expect(page).toHaveURL(/\/login$/);
});

test('工作台按餐次跳转，管理员只读，学生不可直接访问', async ({ page }) => {
  await login(page, '管理员');
  await page.getByRole('link', { name: /午餐/ }).click();
  await expect(page.getByRole('button', { name: '午餐' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '晚餐' }).click();
  await expect(page).toHaveURL(/\/takeout\?view=today&meal=DINNER$/);
  await page.reload();
  await expect(page.getByRole('button', { name: '晚餐' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('tab', { name: '学生名单' }).click();
  await expect(page).toHaveURL(/\/takeout$/);
  await expect(page.getByText(/当前为只读视图/)).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByLabel('行政班').selectOption({ label: '示例二班' });
  await expect(page.getByRole('article')).toHaveCount(5);
  await expect(page.getByRole('article', { name: '示例学生 A' })).toHaveCount(0);
  await switchTo(page, '示例学生 A');
  await expect(page.getByText('当前身份暂无可用模块')).toBeVisible();
  await page.goto('/takeout');
  await expect(page.getByRole('heading', { name: '无访问权限' })).toBeVisible();
});

test('门岗核对未变化的名单时只接收响应头，切换餐次后重新读取', async ({ page }) => {
  await login(page, '门岗');
  const student = page.getByRole('button', { name: '确认示例学生 A领取' });
  await expect(student).toBeEnabled();
  const breakfast = page.getByRole('button', { name: '早餐', exact: true });
  const dinner = page.getByRole('button', { name: '晚餐', exact: true });
  const other = (await breakfast.getAttribute('aria-pressed')) === 'true' ? dinner : breakfast;
  const fresh = page.waitForResponse(/\/api\/takeout\/today\?meal=/);
  await other.click();
  const listed = await fresh;
  expect(listed.status()).toBe(200);
  expect(listed.request().headers()['if-none-match']).toBeUndefined();
  await expect(student).toBeEnabled();
  const next = page.waitForResponse(listed.url());
  await page.getByRole('button', { name: '刷新核对' }).click();
  const checked = await next;
  expect(checked.request().headers()['if-none-match']).toBe(listed.headers().etag);
  // WebKit 的网络事件会把 304 显示为 200。重放相同的条件请求，直接核对传输状态和正文。
  const wire = await page.request.fetch(checked.request());
  expect(wire.status()).toBe(304);
  expect(await wire.body()).toHaveLength(0);
  await expect(student).toBeEnabled();
});

test('手机门岗布局和确认弹窗', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, '门岗');
  await page.getByRole('button', { name: '确认示例学生 A领取' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(Math.abs(box!.y + box!.height / 2 - 422)).toBeLessThanOrEqual(1);
  await noOverflow(page);
  await dialog.getByRole('button', { name: '取消' }).click();
  await page.getByLabel('搜索学生姓名').fill('不存在');
  await expect(page.getByText('没有匹配的学生')).toBeVisible();
  await page.getByRole('button', { name: '清除搜索' }).click();
  await expect(page.getByRole('button', { name: '确认示例学生 A领取' })).toBeVisible();
});

test('主流程自动可访问性检查', async ({ page }) => {
  await page.goto('/login');
  await accessible(page);
  await page.getByRole('button', { name: '一键登录' }).click();
  await expect(page.getByText('今日外卖领取')).toBeVisible();
  await accessible(page);
  await roster(page);
  await expect(page.getByRole('article', { name: '示例学生 B' })).toBeVisible();
  await accessible(page);
  await page.getByRole('button', { name: '为示例学生 A设置外卖权限' }).click();
  await page.getByLabel('规则类型 *').selectOption('WEEKLY');
  await accessible(page);
  await page.keyboard.press('Escape');
  await switchTo(page, '示例门岗');
  await page.getByRole('button', { name: '确认示例学生 A领取' }).click();
  await accessible(page);
});
