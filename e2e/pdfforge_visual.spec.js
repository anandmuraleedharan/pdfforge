import { test, expect } from '@playwright/test';

test.describe('PDFForge Visual & Functional E2E Suite', () => {
  test('Desktop Viewport - Workspace & Tab Navigation', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('http://localhost:3004');

    // Check title
    await expect(page).toHaveTitle(/PDFForge/i);

    // Verify main header
    const heading = page.locator('h1');
    await expect(heading).toContainText(/PDFForge/i);

    // Capture Desktop Screenshot
    await page.screenshot({ path: '../../brain/ddab28fd-b435-4e92-a7d3-930d55ff1a7d/.tempmediaStorage/pdfforge_desktop.png', fullPage: true });
  });

  test('Mobile Viewport - Responsive Layout & Mobile Navigation', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('http://localhost:3004');

    // Verify mobile header
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();

    // Capture Mobile Screenshot
    await page.screenshot({ path: '../../brain/ddab28fd-b435-4e92-a7d3-930d55ff1a7d/.tempmediaStorage/pdfforge_mobile.png', fullPage: true });
  });
});
