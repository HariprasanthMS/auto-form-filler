import { FormFieldInfo, FieldMapping } from './form-field';

/** Popup -> Background Service Worker */
export type PopupMessage =
  | { type: 'START_AUTOFILL' }
  | { type: 'GET_STATUS' }
  | { type: 'GET_PROFILE_EXISTS' };

/** Background -> Content Script */
export type BackgroundToContentMessage =
  | { type: 'EXTRACT_FIELDS' }
  | { type: 'FILL_FIELDS'; mappings: FieldMapping[] };

/** Content Script -> Background (via sendResponse) */
export type ContentResponse =
  | { type: 'FIELDS_EXTRACTED'; fields: FormFieldInfo[] }
  | { type: 'FILL_COMPLETE'; filled: number; skipped: number; errors: string[] }
  | { type: 'ERROR'; error: string };

/** Background -> Popup (via sendResponse) */
export interface StatusResponse {
  state: 'idle' | 'extracting' | 'matching' | 'filling' | 'done' | 'error';
  message: string;
  filled?: number;
  skipped?: number;
}

export interface ProfileExistsResponse {
  exists: boolean;
}
