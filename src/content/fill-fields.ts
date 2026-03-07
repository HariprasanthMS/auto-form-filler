import { FieldMapping } from '../types/form-field';
import { HIGHLIGHT_DURATION_MS, HIGHLIGHT_COLOR } from '../shared/constants';

export interface FillResult {
  filled: number;
  skipped: number;
  errors: string[];
}

export function fillFormFields(mappings: FieldMapping[]): FillResult {
  let filled = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const mapping of mappings) {
    try {
      const element = document.querySelector<HTMLElement>(
        `[data-aff-field-id="${CSS.escape(mapping.fieldId)}"]`
      );

      if (!element) {
        skipped++;
        continue;
      }

      const success = setFieldValue(element, mapping.value);
      if (success) {
        highlightField(element);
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

function setFieldValue(element: HTMLElement, value: string): boolean {
  if (element instanceof HTMLSelectElement) {
    return setSelectValue(element, value);
  }

  if (element instanceof HTMLTextAreaElement) {
    return setTextValue(element, value);
  }

  if (element instanceof HTMLInputElement) {
    switch (element.type) {
      case 'checkbox':
        return setCheckboxValue(element, value);
      case 'radio':
        return setRadioValue(element, value);
      case 'file':
        return false;
      default:
        return setTextValue(element, value);
    }
  }

  return false;
}

/**
 * Sets text value using native property descriptor.
 * This bypasses React/Angular getters/setters so the framework
 * detects the change when we dispatch events.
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

  // Dispatch events in the order frameworks expect
  element.dispatchEvent(new Event('focus', { bubbles: true }));
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.dispatchEvent(new Event('blur', { bubbles: true }));

  return true;
}

function setSelectValue(select: HTMLSelectElement, value: string): boolean {
  // Try exact value match first
  let option = Array.from(select.options).find((o) => o.value === value);

  // Try case-insensitive text match
  if (!option) {
    const lowerValue = value.toLowerCase();
    option = Array.from(select.options).find(
      (o) =>
        o.textContent?.trim().toLowerCase() === lowerValue ||
        o.value.toLowerCase() === lowerValue
    );
  }

  // Try partial match (value contains or is contained in option)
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
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  return false;
}

function setCheckboxValue(checkbox: HTMLInputElement, value: string): boolean {
  const shouldCheck =
    value === 'true' || value === 'yes' || value === '1' || value === 'on';
  if (checkbox.checked !== shouldCheck) {
    checkbox.checked = shouldCheck;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    checkbox.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
  return true;
}

function setRadioValue(radio: HTMLInputElement, value: string): boolean {
  const form = radio.closest('form') || document;
  const radios = form.querySelectorAll<HTMLInputElement>(
    `input[type="radio"][name="${CSS.escape(radio.name)}"]`
  );

  for (const r of radios) {
    if (r.value === value || r.value.toLowerCase() === value.toLowerCase()) {
      r.checked = true;
      r.dispatchEvent(new Event('change', { bubbles: true }));
      r.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return true;
    }
  }

  return false;
}

function highlightField(element: HTMLElement): void {
  const originalOutline = element.style.outline;
  const originalOutlineOffset = element.style.outlineOffset;

  element.style.outline = `2px solid ${HIGHLIGHT_COLOR}`;
  element.style.outlineOffset = '1px';

  setTimeout(() => {
    element.style.outline = originalOutline;
    element.style.outlineOffset = originalOutlineOffset;
  }, HIGHLIGHT_DURATION_MS);
}
