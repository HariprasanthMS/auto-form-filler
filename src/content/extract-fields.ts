import { FormFieldInfo, FieldType, FieldOption } from '../types/form-field';
import { FIELD_ID_PREFIX } from '../shared/constants';

let idCounter = 0;

export function extractFormFields(): FormFieldInfo[] {
  const fields: FormFieldInfo[] = [];
  idCounter = 0;

  const inputs = document.querySelectorAll<HTMLElement>(
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), ' +
      'select, textarea'
  );

  // Group radio buttons by name
  const radioGroups = new Map<string, HTMLInputElement[]>();
  const processed = new Set<HTMLElement>();

  for (const el of inputs) {
    if (el instanceof HTMLInputElement && el.type === 'radio') {
      const groupKey = el.name || el.id;
      const group = radioGroups.get(groupKey) || [];
      group.push(el);
      radioGroups.set(groupKey, group);
      processed.add(el);
      continue;
    }

    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    el.dataset.affFieldId = fieldId;

    fields.push(buildFieldInfo(el, fieldId));
  }

  // Process radio groups
  for (const [, radios] of radioGroups) {
    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    radios.forEach((r) => (r.dataset.affFieldId = fieldId));

    const first = radios[0];
    fields.push({
      fieldId,
      elementId: first.id,
      name: first.name,
      type: 'radio-group',
      label: findLabel(first),
      placeholder: '',
      ariaLabel: first.getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(first),
      nearbyText: getNearbyText(first),
      autocomplete: '',
      required: radios.some((r) => r.required),
      pattern: '',
      maxLength: null,
      options: radios.map((r) => ({
        value: r.value,
        text: findLabel(r) || r.value,
      })),
      currentValue: radios.find((r) => r.checked)?.value || '',
    });
  }

  return fields;
}

function buildFieldInfo(el: HTMLElement, fieldId: string): FormFieldInfo {
  const isInput = el instanceof HTMLInputElement;
  const isSelect = el instanceof HTMLSelectElement;
  const isTextarea = el instanceof HTMLTextAreaElement;

  return {
    fieldId,
    elementId: el.id,
    name: (el as HTMLInputElement).name || '',
    type: getFieldType(el),
    label: findLabel(el),
    placeholder: el.getAttribute('placeholder') || '',
    ariaLabel: el.getAttribute('aria-label') || '',
    ariaDescription: getAriaDescription(el),
    nearbyText: getNearbyText(el),
    autocomplete: el.getAttribute('autocomplete') || '',
    required:
      (el as HTMLInputElement).required ||
      el.getAttribute('aria-required') === 'true',
    pattern: el.getAttribute('pattern') || '',
    maxLength: isInput
      ? (el as HTMLInputElement).maxLength > 0
        ? (el as HTMLInputElement).maxLength
        : null
      : isTextarea
        ? (el as HTMLTextAreaElement).maxLength > 0
          ? (el as HTMLTextAreaElement).maxLength
          : null
        : null,
    options: getOptions(el),
    currentValue: getFieldValue(el),
  };
}

function getFieldType(el: HTMLElement): FieldType {
  if (el instanceof HTMLSelectElement) return 'select';
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  if (el instanceof HTMLInputElement) {
    const type = el.type.toLowerCase();
    switch (type) {
      case 'email':
        return 'email';
      case 'tel':
        return 'tel';
      case 'url':
        return 'url';
      case 'number':
        return 'number';
      case 'date':
      case 'datetime-local':
      case 'month':
      case 'week':
        return 'date';
      case 'checkbox':
        return 'checkbox';
      case 'file':
        return 'file';
      default:
        return 'text';
    }
  }
  return 'text';
}

function findLabel(element: HTMLElement): string {
  // 1. Explicit <label for="id">
  if (element.id) {
    const label = document.querySelector<HTMLLabelElement>(
      `label[for="${CSS.escape(element.id)}"]`
    );
    if (label) return label.textContent?.trim() || '';
  }

  // 2. Wrapping <label>
  const parentLabel = element.closest('label');
  if (parentLabel) {
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll('input, select, textarea')
      .forEach((el) => el.remove());
    const text = clone.textContent?.trim() || '';
    if (text) return text;
  }

  // 3. aria-labelledby
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const ids = labelledBy.split(/\s+/);
    const texts = ids
      .map((id) => document.getElementById(id)?.textContent?.trim())
      .filter(Boolean);
    if (texts.length) return texts.join(' ');
  }

  // 4. aria-label
  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel;

  // 5. Nearby text
  return getNearbyText(element);
}

function getAriaDescription(element: HTMLElement): string {
  const describedBy = element.getAttribute('aria-describedby');
  if (!describedBy) return '';

  const ids = describedBy.split(/\s+/);
  return ids
    .map((id) => document.getElementById(id)?.textContent?.trim())
    .filter(Boolean)
    .join(' ');
}

function getNearbyText(element: HTMLElement): string {
  const texts: string[] = [];

  // Previous sibling element's text
  const prev = element.previousElementSibling;
  if (prev && !isFormElement(prev)) {
    const text = prev.textContent?.trim();
    if (text) texts.push(text);
  }

  // Parent element's direct text nodes
  const parent = element.parentElement;
  if (parent) {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) texts.push(text);
      }
    }
  }

  // Check for heading-like element above
  let sibling = element.previousElementSibling;
  let depth = 0;
  while (sibling && depth < 3) {
    if (/^H[1-6]$/.test(sibling.tagName) || sibling.classList.contains('label')) {
      const text = sibling.textContent?.trim();
      if (text) texts.push(text);
      break;
    }
    sibling = sibling.previousElementSibling;
    depth++;
  }

  return texts
    .filter(Boolean)
    .join(' ')
    .slice(0, 200);
}

function isFormElement(el: Element): boolean {
  return ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(el.tagName);
}

function getOptions(el: HTMLElement): FieldOption[] {
  if (el instanceof HTMLSelectElement) {
    return Array.from(el.options)
      .filter((o) => o.value) // Skip empty placeholder options
      .map((o) => ({
        value: o.value,
        text: o.textContent?.trim() || o.value,
      }));
  }
  return [];
}

function getFieldValue(el: HTMLElement): string {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox') return el.checked ? 'true' : 'false';
    return el.value;
  }
  if (el instanceof HTMLSelectElement) return el.value;
  if (el instanceof HTMLTextAreaElement) return el.value;
  return '';
}
