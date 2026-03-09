import { FormFieldInfo, FieldType, FieldOption, FieldSource } from '../types/form-field';
import { FIELD_ID_PREFIX } from '../shared/constants';

let idCounter = 0;

export function extractFormFields(): FormFieldInfo[] {
  const fields: FormFieldInfo[] = [];
  idCounter = 0;

  // Track elements we've already processed to avoid duplicates
  const processed = new WeakSet<Element>();

  // --- 1. Native form elements ---
  const nativeInputs = document.querySelectorAll<HTMLElement>(
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), ' +
      'select, textarea'
  );

  // Group native radio buttons by name
  const radioGroups = new Map<string, HTMLInputElement[]>();

  for (const el of nativeInputs) {
    if (el instanceof HTMLInputElement && el.type === 'radio') {
      const groupKey = el.name || el.id;
      const group = radioGroups.get(groupKey) || [];
      group.push(el);
      radioGroups.set(groupKey, group);
      processed.add(el);
      continue;
    }

    // Skip inputs nested inside a custom combobox/listbox container —
    // those will be handled (with search semantics) by the combobox extractor below.
    // Do NOT add to processed so the combobox extractor's inner-input check passes.
    if (
      el instanceof HTMLInputElement &&
      el.closest('[role="combobox"], [role="listbox"]')
    ) {
      continue;
    }

    processed.add(el);
    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    el.dataset.affFieldId = fieldId;
    fields.push(buildNativeFieldInfo(el, fieldId));
  }

  // Process native radio groups
  for (const [, radios] of radioGroups) {
    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    radios.forEach((r) => (r.dataset.affFieldId = fieldId));
    const first = radios[0];
    fields.push({
      fieldId,
      elementId: first.id,
      name: first.name,
      type: 'radio-group',
      subType: 'radio',
      source: 'native',
      label: findGroupLabel(first) || findLabel(first),
      placeholder: '',
      ariaLabel: first.getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(first),
      nearbyText: getNearbyText(first),
      autocomplete: '',
      required: radios.some((r) => r.required || r.getAttribute('aria-required') === 'true'),
      pattern: '',
      maxLength: null,
      options: radios.map((r) => ({
        value: r.value,
        text: findLabel(r) || r.value,
      })),
      currentValue: radios.find((r) => r.checked)?.value || '',
    });
  }

  // --- 2. Custom ARIA radiogroups (div/span with role="radiogroup" or role="radio") ---
  const ariaRadioGroups = document.querySelectorAll<HTMLElement>('[role="radiogroup"]');
  for (const group of ariaRadioGroups) {
    if (processed.has(group)) continue;
    processed.add(group);

    const radios = group.querySelectorAll<HTMLElement>('[role="radio"]');
    if (radios.length === 0) continue;

    radios.forEach((r) => processed.add(r));

    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    group.dataset.affFieldId = fieldId;
    radios.forEach((r) => (r.dataset.affFieldId = fieldId));

    fields.push({
      fieldId,
      elementId: group.id,
      name: group.getAttribute('data-automation-id') || group.getAttribute('name') || '',
      type: 'radio-group',
      subType: 'role-radio',
      source: 'custom',
      label: findLabel(group),
      placeholder: '',
      ariaLabel: group.getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(group),
      nearbyText: getNearbyText(group),
      autocomplete: '',
      required: group.getAttribute('aria-required') === 'true',
      pattern: '',
      maxLength: null,
      options: Array.from(radios).map((r) => ({
        value: r.getAttribute('data-value') || r.getAttribute('value') || r.textContent?.trim() || '',
        text: r.textContent?.trim() || r.getAttribute('aria-label') || '',
      })),
      currentValue: getCustomRadioValue(radios),
    });
  }

  // Loose role="radio" not inside a radiogroup
  const looseRadios = document.querySelectorAll<HTMLElement>('[role="radio"]:not([role="radiogroup"] [role="radio"])');
  const looseRadioByGroup = new Map<string, HTMLElement[]>();
  for (const r of looseRadios) {
    if (processed.has(r)) continue;
    processed.add(r);
    // Group by parent element or name
    const parent = r.parentElement;
    const key = r.getAttribute('name') || parent?.id || 'loose';
    const group = looseRadioByGroup.get(key) || [];
    group.push(r);
    looseRadioByGroup.set(key, group);
  }
  for (const [, radios] of looseRadioByGroup) {
    if (radios.length === 0) continue;
    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    radios.forEach((r) => (r.dataset.affFieldId = fieldId));
    fields.push({
      fieldId,
      elementId: radios[0].id,
      name: radios[0].getAttribute('name') || '',
      type: 'radio-group',
      subType: 'role-radio',
      source: 'custom',
      label: findLabel(radios[0].parentElement || radios[0]),
      placeholder: '',
      ariaLabel: radios[0].getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(radios[0]),
      nearbyText: getNearbyText(radios[0]),
      autocomplete: '',
      required: radios.some((r) => r.getAttribute('aria-required') === 'true'),
      pattern: '',
      maxLength: null,
      options: radios.map((r) => ({
        value: r.getAttribute('data-value') || r.getAttribute('value') || r.textContent?.trim() || '',
        text: r.textContent?.trim() || r.getAttribute('aria-label') || '',
      })),
      currentValue: getCustomRadioValue(radios),
    });
  }

  // --- 3. Custom ARIA listbox / combobox (custom dropdowns) ---
  const comboboxes = document.querySelectorAll<HTMLElement>('[role="combobox"], [role="listbox"]');
  for (const combo of comboboxes) {
    if (processed.has(combo)) continue;
    // Skip if it's already inside or actually is a native <select>
    if (combo instanceof HTMLSelectElement) continue;
    // Skip if the combobox wraps a native input we already processed
    const innerInput = combo.querySelector('input');
    if (innerInput && processed.has(innerInput)) continue;
    processed.add(combo);

    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    combo.dataset.affFieldId = fieldId;

    // Try to find associated listbox for options
    const listboxId = combo.getAttribute('aria-owns') || combo.getAttribute('aria-controls');
    let options: FieldOption[] = [];
    if (listboxId) {
      const listbox = document.getElementById(listboxId);
      if (listbox) {
        options = extractListboxOptions(listbox);
      }
    }
    // Also check for options within the combobox itself
    if (options.length === 0 && combo.getAttribute('role') === 'listbox') {
      options = extractListboxOptions(combo);
    }

    fields.push({
      fieldId,
      elementId: combo.id,
      name: combo.getAttribute('data-automation-id') || combo.getAttribute('name') || '',
      type: 'select',
      subType: combo.getAttribute('role') || 'combobox',
      source: 'custom',
      label: findLabel(combo),
      placeholder: combo.getAttribute('placeholder') || innerInput?.getAttribute('placeholder') || '',
      ariaLabel: combo.getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(combo),
      nearbyText: getNearbyText(combo),
      autocomplete: '',
      required: combo.getAttribute('aria-required') === 'true',
      pattern: '',
      maxLength: null,
      options,
      currentValue: innerInput?.value || combo.getAttribute('aria-valuenow') || combo.textContent?.trim().slice(0, 100) || '',
    });
  }

  // --- 4. Custom ARIA checkboxes ---
  const ariaCheckboxes = document.querySelectorAll<HTMLElement>('[role="checkbox"]');
  for (const cb of ariaCheckboxes) {
    if (processed.has(cb)) continue;
    if (cb instanceof HTMLInputElement) continue; // Already handled as native
    processed.add(cb);

    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    cb.dataset.affFieldId = fieldId;

    fields.push({
      fieldId,
      elementId: cb.id,
      name: cb.getAttribute('data-automation-id') || cb.getAttribute('name') || '',
      type: 'checkbox',
      subType: 'role-checkbox',
      source: 'custom',
      label: findLabel(cb),
      placeholder: '',
      ariaLabel: cb.getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(cb),
      nearbyText: getNearbyText(cb),
      autocomplete: '',
      required: cb.getAttribute('aria-required') === 'true',
      pattern: '',
      maxLength: null,
      options: [],
      currentValue: cb.getAttribute('aria-checked') || 'false',
    });
  }

  // --- 5. Custom ARIA switches (toggle switch, treated as checkbox) ---
  const ariaSwitches = document.querySelectorAll<HTMLElement>('[role="switch"]');
  for (const sw of ariaSwitches) {
    if (processed.has(sw)) continue;
    if (sw instanceof HTMLInputElement) continue;
    processed.add(sw);

    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    sw.dataset.affFieldId = fieldId;

    fields.push({
      fieldId,
      elementId: sw.id,
      name: sw.getAttribute('data-automation-id') || sw.getAttribute('name') || '',
      type: 'checkbox',
      subType: 'role-switch',
      source: 'custom',
      label: findLabel(sw),
      placeholder: '',
      ariaLabel: sw.getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(sw),
      nearbyText: getNearbyText(sw),
      autocomplete: '',
      required: sw.getAttribute('aria-required') === 'true',
      pattern: '',
      maxLength: null,
      options: [],
      currentValue: sw.getAttribute('aria-checked') || 'false',
    });
  }

  // --- 6. contenteditable elements (rich text editors) ---
  const editables = document.querySelectorAll<HTMLElement>(
    '[contenteditable="true"], [contenteditable=""]'
  );
  for (const ed of editables) {
    if (processed.has(ed)) continue;
    // Skip very large editable regions (likely the whole page body)
    if (ed.tagName === 'BODY' || ed.tagName === 'HTML') continue;
    processed.add(ed);

    const fieldId = `${FIELD_ID_PREFIX}${idCounter++}`;
    ed.dataset.affFieldId = fieldId;

    fields.push({
      fieldId,
      elementId: ed.id,
      name: ed.getAttribute('data-automation-id') || ed.getAttribute('name') || '',
      type: 'contenteditable',
      subType: 'contenteditable',
      source: 'custom',
      label: findLabel(ed),
      placeholder: ed.getAttribute('placeholder') || ed.getAttribute('data-placeholder') || '',
      ariaLabel: ed.getAttribute('aria-label') || '',
      ariaDescription: getAriaDescription(ed),
      nearbyText: getNearbyText(ed),
      autocomplete: '',
      required: ed.getAttribute('aria-required') === 'true',
      pattern: '',
      maxLength: null,
      options: [],
      currentValue: ed.textContent?.trim().slice(0, 200) || '',
    });
  }

  return fields;
}

// --- Helpers ---

function buildNativeFieldInfo(el: HTMLElement, fieldId: string): FormFieldInfo {
  const isInput = el instanceof HTMLInputElement;
  const isTextarea = el instanceof HTMLTextAreaElement;

  return {
    fieldId,
    elementId: el.id,
    name: (el as HTMLInputElement).name || '',
    type: getFieldType(el),
    subType: isInput ? (el as HTMLInputElement).type.toLowerCase() : el.tagName.toLowerCase(),
    source: 'native',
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
      case 'time':
        return 'date';
      case 'checkbox':
        return 'checkbox';
      case 'file':
        return 'file';
      case 'color':
      case 'range':
        return 'text';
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

  // 5. data-automation-id (Workday specific, often descriptive)
  const automationId = element.getAttribute('data-automation-id');
  if (automationId) {
    // Convert camelCase or kebab-case to readable text
    const readable = automationId
      .replace(/([A-Z])/g, ' $1')
      .replace(/[-_]/g, ' ')
      .trim();
    if (readable.length > 2) return readable;
  }

  // 6. Nearby text
  return getNearbyText(element);
}

/**
 * Find a group-level label for radio/checkbox groups.
 * Looks for <fieldset>/<legend> or radiogroup-level aria attributes.
 */
function findGroupLabel(firstElement: HTMLElement): string {
  // Check for fieldset > legend
  const fieldset = firstElement.closest('fieldset');
  if (fieldset) {
    const legend = fieldset.querySelector('legend');
    if (legend) return legend.textContent?.trim() || '';
  }

  // Check radiogroup parent
  const radiogroup = firstElement.closest('[role="radiogroup"], [role="group"]');
  if (radiogroup) {
    const label = findLabel(radiogroup as HTMLElement);
    if (label) return label;
  }

  return '';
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
    if (text && text.length < 200) texts.push(text);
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
      .filter((o) => o.value)
      .map((o) => ({
        value: o.value,
        text: o.textContent?.trim() || o.value,
      }));
  }
  return [];
}

function extractListboxOptions(listbox: HTMLElement): FieldOption[] {
  const optionEls = listbox.querySelectorAll<HTMLElement>('[role="option"]');
  return Array.from(optionEls).map((o) => ({
    value: o.getAttribute('data-value') || o.getAttribute('value') || o.textContent?.trim() || '',
    text: o.textContent?.trim() || o.getAttribute('aria-label') || '',
  }));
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

function getCustomRadioValue(radios: NodeListOf<HTMLElement> | HTMLElement[]): string {
  for (const r of radios) {
    if (r.getAttribute('aria-checked') === 'true') {
      return r.getAttribute('data-value') || r.getAttribute('value') || r.textContent?.trim() || '';
    }
  }
  return '';
}
