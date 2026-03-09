/**
 * Test bundle – exposes form-fill functions on window.__aff for Playwright tests.
 * NOT included in the production extension build.
 */
import { extractFormFields } from '../content/extract-fields';
import { fillFormFields } from '../content/fill-fields';
import type { FieldMapping } from '../types/form-field';

declare global {
  interface Window {
    __aff: {
      extractFormFields: typeof extractFormFields;
      fillFormFields: (mappings: FieldMapping[]) => ReturnType<typeof fillFormFields>;
    };
  }
}

window.__aff = { extractFormFields, fillFormFields };
