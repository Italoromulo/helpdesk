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

  test('Full cross-role lifecycle: EMPLOYEE opens -> TECHNICIAN claims, adds internal note & resolves -> EMPLOYEE verifies no internal note & closes', async ({ browser }) => {
    const empContext = await browser.newContext();
    const techContext = await browser.newContext();
    const empPage = await empContext.newPage();
    const techPage = await techContext.newPage();

    const title = `E2E Ciclo Completo ${Date.now()}`;
    const internalSecret = `NOTA-INTERNA-SECRETA-${Date.now()}`;

    await loginAs(empPage, 'colaborador@supportdesk.local', 'Colaborador@123');
    await expect(empPage).toHaveURL(/\/tickets/);

    await empPage.goto('/tickets/new');
    await empPage.getByPlaceholder(/ex\.:|não consigo|impressora|título/i).first().fill(title);
    await empPage.locator('textarea').first().fill('Fluxo E2E completo entre colaborador e técnico.');
    const selects = empPage.locator('select');
    if ((await selects.count()) > 0) {
      await selects.first().selectOption({ index: 1 });
    }
    await empPage.getByRole('button', { name: /abrir chamado|enviar|criar/i }).click();
    await expect(empPage).toHaveURL(/\/tickets\/[0-9a-f-]+/i, { timeout: 15000 });
    const ticketUrl = empPage.url();

    // Technician claims, adds internal note, and resolves
    await loginAs(techPage, 'tecnico@supportdesk.local', 'Tecnico@123');
    await expect(techPage).toHaveURL(/\/tickets/);
    await techPage.goto(ticketUrl);
    await expect(techPage.getByText(title)).toBeVisible();

    const claimBtn = techPage.getByRole('button', { name: /Assumir Chamado/i });
    if (await claimBtn.isVisible()) {
      await claimBtn.click();
      await expect(claimBtn).toBeHidden({ timeout: 10000 });
    }

    // Post internal note
    const internalCheckbox = techPage.getByLabel(/Nota interna/i);
    if (await internalCheckbox.isVisible()) {
      await internalCheckbox.check();
    }
    await techPage.locator('textarea').first().fill(internalSecret);
    await techPage.getByRole('button', { name: /Enviar/i }).click();
    await expect(techPage.getByText(internalSecret)).toBeVisible({ timeout: 10000 });

    // Resolve ticket via status select
    const statusSelect = techPage.getByLabel(/Alterar Status/i);
    await statusSelect.selectOption('RESOLVED');
    await expect(techPage.getByText('Resolvido').first()).toBeVisible({ timeout: 10000 });

    // Employee reloads and confirms internal note is NOT visible, then closes ticket
    await empPage.reload();
    await expect(empPage.getByText('Resolvido').first()).toBeVisible({ timeout: 10000 });
    await expect(empPage.getByText(internalSecret)).toHaveCount(0);

    await empPage.getByRole('button', { name: /Confirmar Resolução/i }).click();
    await expect(empPage.getByText('Fechado').first()).toBeVisible({ timeout: 10000 });

    await empContext.close();
    await techContext.close();
  });

  test('Dark mode toggle and font scale setting persist across reload', async ({ page }) => {
    await loginAs(page, 'admin@supportdesk.local', 'Admin@123');
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    await page.getByRole('button', { name: /Alternar para modo noturno/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.goto('/admin/settings');
    await page.getByRole('tab', { name: /Aparência/i }).click();
    await page.getByRole('button', { name: /Grande \(110%\)/i }).click();

    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    const fontSize = await page.evaluate(() => document.documentElement.style.fontSize);
    expect(fontSize).toBe('17.5px');

    // Reset back to light/default
    await page.getByRole('button', { name: /Alternar para modo claro/i }).click();
    await page.getByRole('tab', { name: /Aparência/i }).click();
    await page.getByRole('button', { name: /Padrão \(100%\)/i }).click();
  });
});
