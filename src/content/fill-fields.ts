import { FieldMapping } from '../types/form-field';
import { HIGHLIGHT_DURATION_MS, HIGHLIGHT_COLOR } from '../shared/constants';

export interface FillResult {
  filled: number;
  skipped: number;
  errors: string[];
}

export async function fillFormFields(mappings: FieldMapping[]): Promise<FillResult> {
  let filled = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const mapping of mappings) {
    try {
      // Radio groups stamp all their elements with the same fieldId.
      // querySelector returns only the first — which is fine for native radios
      // (setNativeRadioValue queries by name). For custom radios we need the group.
      const elements = document.querySelectorAll<HTMLElement>(
        `[data-aff-field-id="${CSS.escape(mapping.fieldId)}"]`
      );

      if (elements.length === 0) {
        skipped++;
        continue;
      }

      const first = elements[0];
      const success = await setFieldValue(first, elements, mapping.value);
      if (success) {
        highlightElements(elements);
        filled++;
      } else {
        skipped++;
      }
    } catch (e) {
      errors.push(`Field ${mapping.fieldId}: ${(e as Error).message}`);
      skipped++;
    }
  }

  return { filled, skipped, errors };
}

async function setFieldValue(
  primary: HTMLElement,
  allElements: NodeListOf<HTMLElement>,
  value: string
): Promise<boolean> {
  // --- Native form elements ---
  if (primary instanceof HTMLSelectElement) {
    return setSelectValue(primary, value);
  }

  if (primary instanceof HTMLTextAreaElement) {
    return setTextValue(primary, value);
  }

  if (primary instanceof HTMLInputElement) {
    switch (primary.type) {
      case 'checkbox':
        return setCheckboxValue(primary, value);
      case 'radio':
        return setNativeRadioValue(primary, value);
      case 'file':
        return false;
      case 'date':
        return setDateValue(primary, value);
      case 'month':
        return setMonthValue(primary, value);
      case 'datetime-local':
        return setDateTimeLocalValue(primary, value);
      case 'time':
        return setTextValue(primary, value);
      default:
        return setTextValue(primary, value);
    }
  }

  // --- Custom ARIA widgets ---
  const role = primary.getAttribute('role');

  if (role === 'radiogroup') {
    return setCustomRadioGroupValue(primary, value);
  }

  if (role === 'radio') {
    // All elements with the same fieldId are the radio options
    return setCustomRadioValue(allElements, value);
  }

  if (role === 'combobox' || role === 'listbox') {
    return setCustomComboboxValue(primary, value);
  }

  if (role === 'checkbox' || role === 'switch') {
    return setCustomCheckboxValue(primary, value);
  }

  // contenteditable
  if (
    primary.getAttribute('contenteditable') === 'true' ||
    primary.getAttribute('contenteditable') === ''
  ) {
    return setContentEditableValue(primary, value);
  }

  return false;
}

// ===== Native element setters =====

/**
 * Sets text value using native property descriptor.
 * Bypasses React/Angular getters/setters so frameworks detect the change.
 */
function setTextValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string
): boolean {
  const proto =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;

  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(element, value);
  } else {
    element.value = value;
  }

  dispatchInputEvents(element);
  return true;
}

/**
 * Handles date inputs. Accepts YYYY-MM-DD, MM/DD/YYYY, etc.
 * Normalizes to YYYY-MM-DD for <input type="date">.
 */
function setDateValue(element: HTMLInputElement, value: string): boolean {
  const normalized = normalizeToISODate(value);
  return setTextValue(element, normalized || value);
}

/**
 * Handles month inputs. Accepts YYYY-MM, YYYY-MM-DD, etc.
 * Normalizes to YYYY-MM for <input type="month">.
 */
function setMonthValue(element: HTMLInputElement, value: string): boolean {
  if (/^\d{4}-\d{2}$/.test(value)) {
    return setTextValue(element, value);
  }
  const isoDate = normalizeToISODate(value);
  if (isoDate) {
    return setTextValue(element, isoDate.slice(0, 7));
  }
  return setTextValue(element, value);
}

/**
 * Handles datetime-local inputs. Normalizes to YYYY-MM-DDTHH:MM.
 */
function setDateTimeLocalValue(element: HTMLInputElement, value: string): boolean {
  const isoDate = normalizeToISODate(value);
  if (isoDate) {
    return setTextValue(element, `${isoDate}T00:00`);
  }
  return setTextValue(element, value);
}

function setSelectValue(select: HTMLSelectElement, value: string): boolean {
  // Exact value match
  let option = Array.from(select.options).find((o) => o.value === value);

  // Case-insensitive match
  if (!option) {
    const lowerValue = value.toLowerCase();
    option = Array.from(select.options).find(
      (o) =>
        o.textContent?.trim().toLowerCase() === lowerValue ||
        o.value.toLowerCase() === lowerValue
    );
  }

  // Partial match (contains)
  if (!option) {
    const lowerValue = value.toLowerCase();
    option = Array.from(select.options).find(
      (o) =>
        o.textContent?.trim().toLowerCase().includes(lowerValue) ||
        lowerValue.includes(o.textContent?.trim().toLowerCase() || '')
    );
  }

  if (option) {
    select.value = option.value;
    dispatchInputEvents(select);
    return true;
  }

  return false;
}

function setCheckboxValue(checkbox: HTMLInputElement, value: string): boolean {
  const shouldCheck = isTruthyValue(value);
  if (checkbox.checked !== shouldCheck) {
    checkbox.checked = shouldCheck;
    // Dispatch change/input only — not click, which would toggle the state back
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    checkbox.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
}

function setNativeRadioValue(radio: HTMLInputElement, value: string): boolean {
  const container = radio.closest('form') || document;
  const radios = container.querySelectorAll<HTMLInputElement>(
    `input[type="radio"][name="${CSS.escape(radio.name)}"]`
  );

  // Exact value match
  for (const r of radios) {
    if (r.value === value || r.value.toLowerCase() === value.toLowerCase()) {
      selectNativeRadio(r);
      return true;
    }
  }

  // Match against label text (LLM may return the label text instead of the value attribute)
  const lowerValue = value.toLowerCase();
  for (const r of radios) {
    const label = getRadioLabelText(r).toLowerCase();
    if (label === lowerValue || label.includes(lowerValue) || lowerValue.includes(label)) {
      selectNativeRadio(r);
      return true;
    }
  }

  return false;
}

function selectNativeRadio(radio: HTMLInputElement): void {
  radio.checked = true;
  radio.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  radio.dispatchEvent(new Event('change', { bubbles: true }));
  radio.dispatchEvent(new Event('input', { bubbles: true }));
}

function getRadioLabelText(radio: HTMLInputElement): string {
  if (radio.id) {
    const label = document.querySelector<HTMLLabelElement>(
      `label[for="${CSS.escape(radio.id)}"]`
    );
    if (label) return label.textContent?.trim() || '';
  }
  const parentLabel = radio.closest('label');
  if (parentLabel) {
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('input').forEach((el) => el.remove());
    return clone.textContent?.trim() || '';
  }
  return radio.getAttribute('aria-label') || '';
}

// ===== Custom ARIA widget setters =====

function setCustomRadioGroupValue(group: HTMLElement, value: string): boolean {
  const radios = group.querySelectorAll<HTMLElement>('[role="radio"]');
  return setCustomRadioValue(radios, value);
}

function setCustomRadioValue(
  radios: NodeListOf<HTMLElement> | HTMLElement[],
  value: string
): boolean {
  const radioArray = Array.from(radios);
  const lowerValue = value.toLowerCase();

  // Exact data-value / value match
  for (const r of radioArray) {
    const rValue = r.getAttribute('data-value') || r.getAttribute('value') || '';
    if (rValue === value || rValue.toLowerCase() === lowerValue) {
      clickElement(r);
      return true;
    }
  }

  // Exact text content match
  for (const r of radioArray) {
    const text = r.textContent?.trim().toLowerCase() || '';
    const ariaLabel = (r.getAttribute('aria-label') || '').toLowerCase();
    if (text === lowerValue || ariaLabel === lowerValue) {
      clickElement(r);
      return true;
    }
  }

  // Partial text match
  for (const r of radioArray) {
    const text = r.textContent?.trim().toLowerCase() || '';
    if (text.includes(lowerValue) || lowerValue.includes(text)) {
      clickElement(r);
      return true;
    }
  }

  return false;
}

/**
 * Returns true when a combobox's options are loaded dynamically (search/autocomplete).
 * Detects: aria-autocomplete="list|both", or aria-controls pointing to an empty/absent listbox.
 */
function isSearchableCombobox(combo: HTMLElement, innerInput: HTMLInputElement): boolean {
  const autocomplete =
    innerInput.getAttribute('aria-autocomplete') ||
    combo.getAttribute('aria-autocomplete');
  if (autocomplete === 'list' || autocomplete === 'both') return true;

  const listboxId =
    innerInput.getAttribute('aria-controls') ||
    innerInput.getAttribute('aria-owns') ||
    combo.getAttribute('aria-controls') ||
    combo.getAttribute('aria-owns');

  if (listboxId) {
    const listbox = document.getElementById(listboxId);
    // Listbox exists but is empty → results are dynamic
    if (!listbox || listbox.querySelectorAll('[role="option"]').length === 0) return true;
  }

  return false;
}

/**
 * Types into a search/autocomplete input, waits for the first result to appear,
 * then clicks it. Resolves false on a 4-second timeout.
 */
function setSearchComboboxValue(
  innerInput: HTMLInputElement,
  combo: HTMLElement,
  value: string
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    // Set value via native setter so React/Angular detects it
    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    if (nativeSetter) {
      nativeSetter.call(innerInput, value);
    } else {
      innerInput.value = value;
    }

    innerInput.dispatchEvent(new Event('focus', { bubbles: true }));
    innerInput.dispatchEvent(
      new InputEvent('input', { inputType: 'insertText', data: value, bubbles: true })
    );
    innerInput.dispatchEvent(new Event('change', { bubbles: true }));

    const timeoutId = setTimeout(() => {
      observer.disconnect();
      resolve(false);
    }, 4000);

    const tryClickFirst = (): boolean => {
      // Look in the linked listbox first
      const listboxId =
        innerInput.getAttribute('aria-controls') ||
        innerInput.getAttribute('aria-owns') ||
        combo.getAttribute('aria-controls') ||
        combo.getAttribute('aria-owns');

      if (listboxId) {
        const listbox = document.getElementById(listboxId);
        const first = listbox?.querySelector<HTMLElement>('[role="option"]');
        if (first) {
          clearTimeout(timeoutId);
          observer.disconnect();
          clickElement(first);
          resolve(true);
          return true;
        }
      }

      // Fallback: any visible listbox option in the document
      const first = document.querySelector<HTMLElement>(
        '[role="listbox"] [role="option"]:first-child, ' +
        '[role="option"]:not([aria-selected="false"]):first-child'
      );
      if (first) {
        clearTimeout(timeoutId);
        observer.disconnect();
        clickElement(first);
        resolve(true);
        return true;
      }

      return false;
    };

    // Check immediately in case options were already present
    if (tryClickFirst()) return;

    // Otherwise watch for options to appear
    const observer = new MutationObserver(() => {
      tryClickFirst();
    });

    observer.observe(document.body, { childList: true, subtree: true });
  });
}

async function setCustomComboboxValue(combo: HTMLElement, value: string): Promise<boolean> {
  const innerInput = combo.querySelector<HTMLInputElement>('input');

  if (innerInput) {
    // Search/autocomplete combobox: type and wait for results
    if (isSearchableCombobox(combo, innerInput)) {
      return setSearchComboboxValue(innerInput, combo, value);
    }

    // Static combobox: set value directly
    setTextValue(innerInput, value);
    return true;
  }

  // Try opening the dropdown by clicking
  clickElement(combo);

  // Try to select from associated listbox
  const listboxId =
    combo.getAttribute('aria-owns') || combo.getAttribute('aria-controls');
  if (listboxId) {
    const listbox = document.getElementById(listboxId);
    if (listbox) {
      const matched = selectFromListbox(listbox, value);
      if (matched) return true;
    }
  }

  // Check for options within the combobox itself
  const matched = selectFromListbox(combo, value);
  if (matched) return true;

  // Last resort: set inner text
  combo.textContent = value;
  return true;
}

function selectFromListbox(listbox: HTMLElement, value: string): boolean {
  const options = listbox.querySelectorAll<HTMLElement>('[role="option"]');
  const lowerValue = value.toLowerCase();

  // Exact match first
  for (const opt of options) {
    const optValue =
      opt.getAttribute('data-value') || opt.getAttribute('value') || '';
    const optText = opt.textContent?.trim() || '';
    if (optValue === value || optText.toLowerCase() === lowerValue) {
      clickElement(opt);
      return true;
    }
  }

  // Partial match
  for (const opt of options) {
    const optText = (opt.textContent?.trim() || '').toLowerCase();
    if (optText.includes(lowerValue) || lowerValue.includes(optText)) {
      clickElement(opt);
      return true;
    }
  }

  return false;
}

function setCustomCheckboxValue(element: HTMLElement, value: string): boolean {
  const shouldCheck = isTruthyValue(value);
  const isChecked = element.getAttribute('aria-checked') === 'true';
  if (isChecked !== shouldCheck) {
    clickElement(element);
  }
  return true;
}

function setContentEditableValue(element: HTMLElement, value: string): boolean {
  element.focus();
  element.textContent = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.dispatchEvent(new Event('blur', { bubbles: true }));
  return true;
}

// ===== Utility functions =====

/**
 * Simulates a real user click: pointer events → mouse events → keyboard space.
 * Covers React, Angular, Vue synthetic event systems and native ARIA widgets.
 */
function clickElement(element: HTMLElement): void {
  element.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true })
  );
  element.dispatchEvent(
    new PointerEvent('pointerup', { bubbles: true, cancelable: true, isPrimary: true })
  );
  element.dispatchEvent(
    new MouseEvent('mousedown', { bubbles: true, cancelable: true })
  );
  element.dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, cancelable: true })
  );
  element.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true })
  );
  element.focus();
  // Keyboard Space fallback for ARIA widgets that handle keydown but not click
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true })
  );
  element.dispatchEvent(
    new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true })
  );
}

function dispatchInputEvents(element: HTMLElement): void {
  element.dispatchEvent(new Event('focus', { bubbles: true }));
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.dispatchEvent(new Event('blur', { bubbles: true }));
}

function isTruthyValue(value: string): boolean {
  const lower = value.toLowerCase().trim();
  return (
    lower === 'true' || lower === 'yes' || lower === '1' || lower === 'on'
  );
}

/**
 * Attempts to parse various date formats and normalize to YYYY-MM-DD.
 */
function normalizeToISODate(value: string): string | null {
  // Already ISO: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

  // YYYY-MM (month only) -> YYYY-MM-01
  if (/^\d{4}-\d{2}$/.test(value)) return `${value}-01`;

  // MM/DD/YYYY
  const usFormat = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usFormat) {
    return `${usFormat[3]}-${usFormat[1].padStart(2, '0')}-${usFormat[2].padStart(2, '0')}`;
  }

  // DD-MM-YYYY or DD.MM.YYYY
  const euFormat = value.match(/^(\d{1,2})[.\-](\d{1,2})[.\-](\d{4})$/);
  if (euFormat) {
    return `${euFormat[3]}-${euFormat[2].padStart(2, '0')}-${euFormat[1].padStart(2, '0')}`;
  }

  // Try native Date parsing as last resort
  const d = new Date(value);
  if (!isNaN(d.getTime())) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  return null;
}

function highlightElements(elements: NodeListOf<HTMLElement>): void {
  for (const element of elements) {
    const originalOutline = element.style.outline;
    const originalOutlineOffset = element.style.outlineOffset;

    element.style.outline = `2px solid ${HIGHLIGHT_COLOR}`;
    element.style.outlineOffset = '1px';

    setTimeout(() => {
      element.style.outline = originalOutline;
      element.style.outlineOffset = originalOutlineOffset;
    }, HIGHLIGHT_DURATION_MS);
  }
}
