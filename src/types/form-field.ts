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
  | 'hidden';

export interface FieldOption {
  value: string;
  text: string;
}

export interface FormFieldInfo {
  fieldId: string;
  elementId: string;
  name: string;
  type: FieldType;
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
