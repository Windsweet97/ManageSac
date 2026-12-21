import { render, screen, fireEvent } from '@testing-library/react';
import { it, expect } from 'vitest';
import { LanguageProvider, LanguageSwitch, useTranslation, demoName } from './language';
function Form() {
  const t = useTranslation();
  return (
    <form>
      <label>
        {t('假別')}
        <select name="假別">
          <option value="病假">{t('病假')}</option>
        </select>
      </label>
      <input aria-label="note" defaultValue="今天請假" />
      <p>{t('外卖领取')}</p>
    </form>
  );
}
it('keeps pending input and API values when switching languages and remembers the choice', () => {
  localStorage.removeItem('managesac.locale');
  const app = (
    <LanguageProvider>
      <LanguageSwitch />
      <Form />
    </LanguageProvider>
  );
  const view = render(app);
  fireEvent.click(screen.getByText('English'));
  expect(screen.getByLabelText('Leave type')).toHaveValue('病假');
  expect(screen.getByText('Sick leave')).toBeVisible();
  expect(screen.getByText('Takeout pickup')).toBeVisible();
  expect(screen.getByLabelText('note')).toHaveValue('今天請假');
  view.unmount();
  render(app);
  expect(document.documentElement.lang).toBe('en');
  fireEvent.click(screen.getByText('中文'));
  expect(screen.getByLabelText('假別')).toHaveValue('病假');
  expect(demoName('王一', () => '')).toBe('王一');
  localStorage.removeItem('managesac.locale');
});
