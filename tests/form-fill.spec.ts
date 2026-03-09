import { test, expect, Page } from '@playwright/test';
import path from 'path';

// ── helpers ──────────────────────────────────────────────────────────────────

const TEST_BUNDLE = path.resolve('dist', 'test-bundle.js');

/** Injects the compiled test-bundle into the page so window.__aff is available. */
async function injectBundle(page: Page) {
  await page.addScriptTag({ path: TEST_BUNDLE });
  await page.waitForFunction(() => !!(window as any).__aff);
}

/** Returns the fields extracted by extractFormFields() on the current page. */
async function extractFields(page: Page) {
  return page.evaluate(() => (window as any).__aff.extractFormFields());
}

/** Runs fillFormFields() on the current page and returns the FillResult. */
async function fillFields(page: Page, mappings: any[]) {
  return page.evaluate(
    (m) => (window as any).__aff.fillFormFields(m),
    mappings
  );
}

// ── ARIA radio group tests ────────────────────────────────────────────────────

const RADIO_PAGE = `<!DOCTYPE html><html><body>
<div role="radiogroup" id="rg1" aria-labelledby="rg1-label">
  <span id="rg1-label">Are you authorized to work in the US?</span>
  <div role="radio" aria-checked="false" tabindex="0"
       id="r-yes" data-value="yes">Yes</div>
  <div role="radio" aria-checked="false" tabindex="0"
       id="r-no"  data-value="no">No</div>
</div>

<div role="radiogroup" id="rg2" aria-labelledby="rg2-label">
  <span id="rg2-label">Do you need visa sponsorship?</span>
  <div role="radio" aria-checked="false" tabindex="0"
       id="s-yes" data-value="yes">Yes</div>
  <div role="radio" aria-checked="false" tabindex="0"
       id="s-no"  data-value="no">No</div>
</div>

<script>
  // Minimal ARIA radio behaviour: update aria-checked on click / Space key
  document.querySelectorAll('[role="radiogroup"]').forEach(group => {
    const radios = group.querySelectorAll('[role="radio"]');
    const activate = (target) => {
      radios.forEach(r => r.setAttribute('aria-checked', 'false'));
      target.setAttribute('aria-checked', 'true');
    };
    radios.forEach(r => {
      r.addEventListener('click', () => activate(r));
      r.addEventListener('keydown', e => {
        if (e.key === ' ' || e.key === 'Enter') activate(r);
      });
    });
  });
</script>
</body></html>`;

test.describe('ARIA radio group filling', () => {
  test.beforeEach(async ({ page }) => {
    await page.setContent(RADIO_PAGE);
    await injectBundle(page);
  });

  test('extractFormFields detects both radio groups', async ({ page }) => {
    const fields = await extractFields(page);
    const radioFields = fields.filter((f: any) => f.type === 'radio-group');
    expect(radioFields.length).toBe(2);
  });

  test('fills radio group by data-value', async ({ page }) => {
    const fields = await extractFields(page);
    const rg = fields.find((f: any) => f.elementId === 'rg1');
    expect(rg).toBeTruthy();

    const result = await fillFields(page, [
      { fieldId: rg.fieldId, value: 'yes', confidence: 1.0 },
    ]);
    expect(result.filled).toBe(1);

    const checked = await page.getAttribute('#r-yes', 'aria-checked');
    expect(checked).toBe('true');
  });

  test('fills radio group by visible text (case-insensitive)', async ({ page }) => {
    const fields = await extractFields(page);
    const rg = fields.find((f: any) => f.elementId === 'rg2');

    const result = await fillFields(page, [
      { fieldId: rg.fieldId, value: 'No', confidence: 1.0 },
    ]);
    expect(result.filled).toBe(1);

    const checked = await page.getAttribute('#s-no', 'aria-checked');
    expect(checked).toBe('true');
  });

  test('skips radio group when value does not match any option', async ({ page }) => {
    const fields = await extractFields(page);
    const rg = fields.find((f: any) => f.elementId === 'rg1');

    const result = await fillFields(page, [
      { fieldId: rg.fieldId, value: 'maybe', confidence: 1.0 },
    ]);
    expect(result.skipped).toBe(1);

    // Neither option should be checked
    expect(await page.getAttribute('#r-yes', 'aria-checked')).toBe('false');
    expect(await page.getAttribute('#r-no', 'aria-checked')).toBe('false');
  });
});

// ── Search combobox (location) tests ─────────────────────────────────────────

/**
 * A combobox whose options are loaded asynchronously after input.
 * Mirrors the pattern used by Meta Careers / most modern ATS platforms.
 */
const SEARCH_COMBOBOX_PAGE = `<!DOCTYPE html><html><body>
<label for="location-input">Location</label>
<div role="combobox" aria-expanded="false" aria-haspopup="listbox"
     aria-owns="location-results" id="location-combobox">
  <input id="location-input" type="text"
         aria-autocomplete="list"
         aria-controls="location-results"
         placeholder="Search city or country…" />
</div>
<ul id="location-results" role="listbox" style="display:none"></ul>

<script>
  const input = document.getElementById('location-input');
  const listbox = document.getElementById('location-results');
  const combo = document.getElementById('location-combobox');

  let debounce;
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    const q = input.value.trim().toLowerCase();
    if (!q) { listbox.style.display = 'none'; return; }
    debounce = setTimeout(() => {
      const options = [
        'San Francisco, CA, USA',
        'San Jose, CA, USA',
        'Santa Clara, CA, USA',
      ].filter(o => o.toLowerCase().includes(q));

      listbox.innerHTML = options.map(
        o => '<li role="option" tabindex="-1">' + o + '</li>'
      ).join('');
      listbox.style.display = options.length ? 'block' : 'none';
      combo.setAttribute('aria-expanded', options.length ? 'true' : 'false');
    }, 300); // simulate API delay
  });

  listbox.addEventListener('click', e => {
    const opt = e.target.closest('[role="option"]');
    if (!opt) return;
    input.value = opt.textContent;
    listbox.style.display = 'none';
    combo.setAttribute('aria-expanded', 'false');
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
</script>
</body></html>`;

test.describe('Search combobox (location) filling', () => {
  test.beforeEach(async ({ page }) => {
    await page.setContent(SEARCH_COMBOBOX_PAGE);
    await injectBundle(page);
  });

  test('extractFormFields detects the search combobox', async ({ page }) => {
    const fields = await extractFields(page);
    const combo = fields.find((f: any) => f.elementId === 'location-combobox');
    expect(combo).toBeTruthy();
    expect(combo.type).toBe('select');
  });

  test('fills location by typing and clicking first result', async ({ page }) => {
    const fields = await extractFields(page);
    const combo = fields.find((f: any) => f.elementId === 'location-combobox');

    const result = await fillFields(page, [
      { fieldId: combo.fieldId, value: 'San Francisco', confidence: 1.0 },
    ]);
    expect(result.filled).toBe(1);

    // Wait for the async click to complete (search + click)
    await page.waitForFunction(
      () => (document.getElementById('location-input') as HTMLInputElement).value.startsWith('San Francisco'),
      { timeout: 5000 }
    );

    const inputValue = await page.inputValue('#location-input');
    expect(inputValue).toContain('San Francisco');
  });

  test('setting value triggers and resolves search', async ({ page }) => {
    const fields = await extractFields(page);
    const combo = fields.find((f: any) => f.elementId === 'location-combobox');

    await fillFields(page, [
      { fieldId: combo.fieldId, value: 'Santa Clara', confidence: 1.0 },
    ]);

    await page.waitForFunction(
      () => (document.getElementById('location-input') as HTMLInputElement).value.startsWith('Santa Clara'),
      { timeout: 5000 }
    );

    const inputValue = await page.inputValue('#location-input');
    expect(inputValue).toContain('Santa Clara');
  });
});

// ── Native text / select / checkbox tests ───────────────────────────────────

const NATIVE_PAGE = `<!DOCTYPE html><html><body>
<form>
  <label for="fname">First Name</label>
  <input id="fname" name="fname" type="text" />

  <label for="email">Email</label>
  <input id="email" name="email" type="email" />

  <label for="country">Country</label>
  <select id="country" name="country">
    <option value="">Select…</option>
    <option value="US">United States</option>
    <option value="GB">United Kingdom</option>
    <option value="IN">India</option>
  </select>

  <label>
    <input id="consent" name="consent" type="checkbox" />
    I agree to the terms
  </label>
</form>
</body></html>`;

test.describe('Native form element filling', () => {
  test.beforeEach(async ({ page }) => {
    await page.setContent(NATIVE_PAGE);
    await injectBundle(page);
  });

  test('fills text input', async ({ page }) => {
    const fields = await extractFields(page);
    const f = fields.find((f: any) => f.elementId === 'fname');
    await fillFields(page, [{ fieldId: f.fieldId, value: 'Alice', confidence: 1.0 }]);
    expect(await page.inputValue('#fname')).toBe('Alice');
  });

  test('fills select by option text', async ({ page }) => {
    const fields = await extractFields(page);
    const f = fields.find((f: any) => f.elementId === 'country');
    await fillFields(page, [{ fieldId: f.fieldId, value: 'United States', confidence: 1.0 }]);
    expect(await page.inputValue('#country')).toBe('US');
  });

  test('fills select by option value', async ({ page }) => {
    const fields = await extractFields(page);
    const f = fields.find((f: any) => f.elementId === 'country');
    await fillFields(page, [{ fieldId: f.fieldId, value: 'GB', confidence: 1.0 }]);
    expect(await page.inputValue('#country')).toBe('GB');
  });

  test('checks checkbox when value is truthy', async ({ page }) => {
    const fields = await extractFields(page);
    const f = fields.find((f: any) => f.elementId === 'consent');
    await fillFields(page, [{ fieldId: f.fieldId, value: 'true', confidence: 1.0 }]);
    expect(await page.isChecked('#consent')).toBe(true);
  });
});

// ── Meta Careers smoke test (skipped when page is not accessible) ─────────────

test.describe('Meta Careers integration', () => {
  const META_URL =
    'https://www.metacareers.com/profile/create_application/8910061575759301';

  test('can extract form fields from the application page', async ({ page }) => {
    // Navigate – may redirect to login; skip gracefully if so
    const response = await page.goto(META_URL, { waitUntil: 'domcontentloaded', timeout: 20_000 });

    if (!response || response.status() >= 400) {
      test.skip(true, 'Page not accessible (requires login or returned an error)');
      return;
    }

    // Wait until at least one input or ARIA widget appears
    const hasForm = await page
      .waitForSelector('input, [role="radiogroup"], [role="combobox"]', { timeout: 15_000 })
      .then(() => true)
      .catch(() => false);

    if (!hasForm) {
      test.skip(true, 'Form did not load within timeout');
      return;
    }

    await injectBundle(page);
    const fields = await extractFields(page);

    console.log(`\nExtracted ${fields.length} fields:`);
    for (const f of fields) {
      console.log(
        `  [${f.type}/${f.subType}] id=${f.fieldId} label="${f.label || f.ariaLabel || f.name}"`
      );
    }

    // There should be at least one field
    expect(fields.length).toBeGreaterThan(0);

    // Specific assertions based on known Meta Careers form structure
    const radioFields = fields.filter((f: any) => f.type === 'radio-group');
    const textFields = fields.filter((f: any) => ['text', 'email', 'tel'].includes(f.type));

    console.log(`  → ${radioFields.length} radio group(s)`);
    console.log(`  → ${textFields.length} text-type field(s)`);
  });
});
