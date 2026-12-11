import { test, expect } from '@playwright/test';

async function loginAs(page, email, password) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /entrar/i }).click();
}

test.describe('SupportDesk Real E2E Flows', () => {
  test('EMPLOYEE logs in and opens a new ticket persisted in PostgreSQL', async ({ page }) => {
    await loginAs(page, 'colaborador@supportdesk.local', 'Colaborador@123');
    await expect(page).toHaveURL(/\/tickets/);

    await page.goto('/tickets/new');
    const uniqueTitle = `E2E Chamado ${Date.now()}`;
    await page.getByPlaceholder(/ex\.:|não consigo|impressora|título/i).first().fill(uniqueTitle);
    await page.locator('textarea').first().fill('Descrição detalhada criada via Playwright E2E.');

    const selects = page.locator('select');
    const selectCount = await selects.count();
    if (selectCount > 0) {
      await selects.first().selectOption({ index: 1 });
    }

    await page.getByRole('button', { name: /abrir chamado|enviar|criar/i }).click();
    await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]+/i, { timeout: 15000 });
    await expect(page.getByText(uniqueTitle)).toBeVisible();
  });

  test('TECHNICIAN accesses Wallboard TV mode and ITIL Changes page', async ({ page }) => {
    await loginAs(page, 'tecnico@supportdesk.local', 'Tecnico@123');
    await expect(page).toHaveURL(/\/tickets/);

    await page.goto('/wallboard');
    await expect(page.getByText(/Wallboard — Monitoramento de Fila/i)).toBeVisible();
    await expect(page.getByText(/Equipe Técnica e Plantão/i)).toBeVisible();

    await page.goto('/changes');
    await expect(page.getByText(/Gestão de Mudanças/i)).toBeVisible();
  });

  test('ADMIN accesses Dashboard, Users CSV import button, and Assets', async ({ page }) => {
    await loginAs(page, 'admin@supportdesk.local', 'Admin@123');
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    await page.goto('/admin/users');
    await expect(page.getByRole('button', { name: /Importar CSV/i })).toBeVisible();

    await page.goto('/assets');
    await expect(page.getByRole('button', { name: /Importar CSV/i })).toBeVisible();
  });
});
