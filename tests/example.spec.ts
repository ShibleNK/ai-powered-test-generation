import { test, expect } from '@playwright/test';

test('has title', async ({ page }) => {
  await page.goto('https://playwright.dev/');

  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle(/Playwright/);
});

test('get started link', async ({ page }) => {
  await page.goto('https://playwright.dev/');

  // Click the get started link.
  await page.getByRole('link', { name: 'Get started' }).click();

  // Expects page to have a heading with the name of Installation.
  await expect(page.getByRole('heading', { name: 'Installation' })).toBeVisible();
});

test('Mashable site test - loading, search input, and tag filters', async ({ page }) => {
  // Block problematic scripts and tracking/analytics that trigger popups
  await page.route('**/*mashable.js*', route => route.abort());
  await page.route('**/analytics/**', route => route.abort());
  await page.route('**/tracker/**', route => route.abort());
  await page.route('**/*consent*', route => route.abort());
  await page.route('**/ads/**', route => route.abort());
  
  // Set localStorage to bypass cookie consent before page loads
  await page.addInitScript(() => {
    localStorage.setItem('hasAgreedToConsent', 'true');
    localStorage.setItem('cookieConsent', 'true');
    localStorage.setItem('consentPreferences', JSON.stringify({
      analytics: true,
      marketing: true,
      functional: true
    }));
  });

  await page.goto('https://mashable.com/', { waitUntil: 'domcontentloaded' }).catch(() => {
    console.log('Page load had issues but continuing...');
  });

  // Dismiss popups and banners
  await dismissMashablePopups(page);

  // Verify Mashable blog loads correctly
  const pageTitle = await page.title();
  expect(pageTitle).toContain('Mashable');

  // Wait for article content to be visible - use multiple selectors
  const articleSelectors = [
    'article',
    '[data-testid*="article"]',
    '[class*="article"]',
    '[class*="story"]',
    'div[class*="card"] h2',
    'a[href*="/article/"]'
  ];

  let articleFound = false;
  for (const selector of articleSelectors) {
    const elements = page.locator(selector);
    const count = await elements.count();
    if (count > 0) {
      await expect(elements.first()).toBeVisible({ timeout: 8000 });
      articleFound = true;
      break;
    }
  }

  expect(articleFound).toBeTruthy();

  // Test search functionality
  const searchInput = page.locator(
    'input[type="search"], input[placeholder*="search" i], input[aria-label*="search" i], [role="searchbox"]'
  ).first();
  
  await expect(searchInput).toBeVisible({ timeout: 8000 });

  // Type search query
  const searchQuery = 'AI';
  await searchInput.fill(searchQuery);
  await page.keyboard.press('Enter');

  // Wait for search results to load
  await page.waitForTimeout(2000);
  await page.waitForLoadState('domcontentloaded').catch(() => {});

  // Verify search results are displayed
  articleFound = false;
  for (const selector of articleSelectors) {
    const elements = page.locator(selector);
    const count = await elements.count();
    if (count > 0) {
      await expect(elements.first()).toBeVisible({ timeout: 5000 });
      articleFound = true;
      break;
    }
  }
  expect(articleFound).toBeTruthy();

  // Go back to main page to test tag filtering
  await page.goto('https://mashable.com/', { waitUntil: 'domcontentloaded' });
  await dismissMashablePopups(page);

  // Wait for content to load
  await page.waitForTimeout(1500);

  // Find and click a tag/category to filter posts
  const tagSelectors = [
    'a[href*="/tag/"]',
    'a[href*="/topic/"]',
    'a[href*="/category/"]',
    '[class*="tag"] a',
    'button[class*="tag"]'
  ];

  let tagClicked = false;
  for (const selector of tagSelectors) {
    const tags = page.locator(selector);
    const count = await tags.count();
    if (count > 0) {
      const tag = tags.nth(0);
      if (await tag.isVisible({ timeout: 2000 }).catch(() => false)) {
        await tag.click();
        tagClicked = true;
        break;
      }
    }
  }

  if (tagClicked) {
    // Wait for filtered results to load
    await page.waitForTimeout(2000);
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    
    // Verify filtered posts are displayed
    articleFound = false;
    for (const selector of articleSelectors) {
      const elements = page.locator(selector);
      const count = await elements.count();
      if (count > 0) {
        articleFound = true;
        break;
      }
    }
    expect(articleFound).toBeTruthy();
  }
});

// Helper function to dismiss Mashable popups
async function dismissMashablePopups(page: any) {
  // Try multiple strategies to dismiss popups
  
  // Strategy 0: Set consent preferences via DOM manipulation
  try {
    await page.evaluate(() => {
      // Remove common popup containers
      const popupSelectors = [
        '[class*="popup"]',
        '[class*="modal"]',
        '[class*="banner"]',
        '[class*="consent"]',
        '[role="dialog"]',
        '[aria-modal="true"]'
      ];
      
      popupSelectors.forEach(selector => {
        try {
          const elements = document.querySelectorAll(selector);
          elements.forEach(el => {
            const style = window.getComputedStyle(el);
            if (style.display !== 'none') {
              (el as HTMLElement).style.display = 'none';
            }
          });
        } catch (e) {}
      });
    });
  } catch (e) {}

  // Strategy 1: Press Escape key multiple times
  for (let i = 0; i < 3; i++) {
    try {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    } catch (e) {}
  }

  // Strategy 2: Click close buttons and consent buttons
  const clickSelectors = [
    'button[aria-label*="close" i]',
    'button[aria-label*="dismiss" i]',
    'button[class*="close"]',
    'button[class*="dismiss"]',
    '[role="dialog"] button:first-child',
    '.modal-close',
    'button[aria-label="Close"]',
    'button:has-text("Accept All")',
    'button:has-text("Accept")',
    'button:has-text("Agree")',
    'button:has-text("I agree")',
    'button:has-text("I understand")',
    'button:has-text("Continue")',
    'button:has-text("Confirm my Choices")',
    '[data-testid*="close"]',
    '[data-testid*="dismiss"]'
  ];

  for (const selector of clickSelectors) {
    try {
      const elements = page.locator(selector);
      const count = await elements.count();
      for (let i = 0; i < Math.min(count, 5); i++) {
        try {
          const button = elements.nth(i);
          if (await button.isVisible({ timeout: 500 }).catch(() => false)) {
            await button.click().catch(() => {});
            await page.waitForTimeout(200);
          }
        } catch (e) {}
      }
    } catch (e) {}
  }

  // Strategy 3: Additional popup removal via DOM
  try {
    await page.evaluate(() => {
      // Hide overlays
      const overlays = document.querySelectorAll('[class*="overlay"], [class*="backdrop"]');
      overlays.forEach((el: Element) => {
        (el as HTMLElement).style.display = 'none';
      });
      
      // Restore body scroll
      document.body.style.overflow = 'auto';
      document.documentElement.style.overflow = 'auto';
    });
  } catch (e) {}

  await page.waitForTimeout(500);
}
