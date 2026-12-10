import { test, expect, type BrowserContext, type Page } from '@playwright/test';

const NOTICE = {
  title: '점검 안내',
  body: '12월 10일 02:00~04:00에 점검해요.',
};

// 같은 context의 모든 탭에 공지 파일 응답을 준다
async function mockNotice(context: BrowserContext) {
  await context.route('**/notice.json', (route) =>
    route.fulfill({ json: NOTICE }),
  );
}

// "열리지 않는다"는 공지 파일을 받은 뒤에 확인해야 판단이 끝난 상태다
async function gotoAndWaitForNotice(
  page: Page,
  navigate: () => Promise<unknown>,
) {
  const noticeResponse = page.waitForResponse('**/notice.json');
  await navigate();
  await noticeResponse;
  await expect(page.getByRole('button', { name: '공부 시작' })).toBeVisible();
}

function getNoticeDialog(page: Page) {
  return page.getByRole('dialog', { name: NOTICE.title });
}

test.describe('공지 접근성 흐름', () => {
  test.beforeEach(async ({ context, page }) => {
    await mockNotice(context);
    await page.goto('/');
  });

  test.describe('N-A. 공지를 보고 다시 보지 않기로 닫는다', () => {
    test('공지가 열리면 "다시 보지 않기"로 포커스가 이동한다', async ({
      page,
    }) => {
      await expect(getNoticeDialog(page)).toBeVisible();
      const checkbox = page.getByRole('checkbox', { name: '다시 보지 않기' });
      await expect(checkbox).toBeFocused();
      await expect(checkbox).not.toBeChecked();
    });

    test('체크하고 확인으로 닫으면 새 탭에서도 열리지 않는다', async ({
      context,
      page,
    }) => {
      const checkbox = page.getByRole('checkbox', { name: '다시 보지 않기' });
      await expect(checkbox).toBeFocused();
      await checkbox.press('Space');
      await expect(checkbox).toBeChecked();
      await page.keyboard.press('Tab');
      const confirm = page.getByRole('button', { name: '확인' });
      await expect(confirm).toBeFocused();
      await confirm.press('Enter');
      await expect(getNoticeDialog(page)).toBeHidden();
      await expect(
        page.getByRole('button', { name: '공부 시작' }),
      ).toBeVisible();

      const newTab = await context.newPage();
      await gotoAndWaitForNotice(newTab, () => newTab.goto('/'));
      await expect(getNoticeDialog(newTab)).toBeHidden();
    });
  });

  test.describe('N-B. 공지를 그냥 닫으면 새로고침했을 때 다시 본다', () => {
    test('Esc로 닫으면 새로고침했을 때 다시 열린다', async ({ page }) => {
      const checkbox = page.getByRole('checkbox', { name: '다시 보지 않기' });
      await expect(checkbox).toBeFocused();
      await checkbox.press('Escape');
      await expect(getNoticeDialog(page)).toBeHidden();

      await page.reload();
      await expect(getNoticeDialog(page)).toBeVisible();
    });
  });
});
