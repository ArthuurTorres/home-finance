const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push('[E] ' + msg.text()); });
  page.on('pageerror', err => errors.push('[PAGE] ' + err.message));

  await page.goto('http://localhost:5173');
  await page.waitForTimeout(2000);

  await page.locator('input[type="email"]').fill('onboarding.teste@homefinance.test');
  await page.locator('input[type="password"]').fill('Testar@2026');
  await page.locator('button[type="submit"]').click();
  await page.waitForTimeout(3000);
  console.log('After login:', page.url());

  await page.locator('button', { hasText: 'Cartões' }).first().click();
  await page.waitForTimeout(2000);
  console.log('After Cartões:', page.url());

  const text = await page.locator('body').innerText();
  console.log('Body text:', text.slice(0, 300));
  console.log('ERRORS:', errors.join('\n') || 'none');
  await browser.close();
})();
