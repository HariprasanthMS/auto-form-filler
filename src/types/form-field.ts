export type FieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'url'
  | 'number'
  | 'date'
  | 'textarea'
  | 'select'
  | 'radio-group'
  | 'checkbox'
  | 'checkbox-group'
  | 'file'
  | 'hidden'
  | 'contenteditable';

/** Whether the element is a native form control or a custom ARIA widget. */
export type FieldSource = 'native' | 'custom';

export interface FieldOption {
  value: string;
  text: string;
}

export interface FormFieldInfo {
  fieldId: string;
  elementId: string;
  name: string;
  type: FieldType;
  /** The raw input type attribute (e.g., 'month', 'datetime-local'). */
  subType: string;
  /** Whether this is a native form element or a custom ARIA widget. */
  source: FieldSource;
  label: string;
  placeholder: string;
  ariaLabel: string;
  ariaDescription: string;
  nearbyText: string;
  autocomplete: string;
  required: boolean;
  pattern: string;
  maxLength: number | null;
  options: FieldOption[];
  currentValue: string;
}

export interface FieldMapping {
  fieldId: string;
  value: string;
  confidence: number;
}

export interface MatchResult {
  mappings: FieldMapping[];
  unmatchedFields: string[];
}
