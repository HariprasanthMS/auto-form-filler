import { FormFieldInfo, MatchResult } from '../types/form-field';
import { UserProfile } from '../types/user-profile';

/**
 * Abstract interface for LLM backends.
 * Implement this to add a new LLM provider.
 */
export interface LLMProvider {
  readonly name: string;
  isAvailable(): Promise<boolean>;
  matchFields(formFields: FormFieldInfo[], userData: UserProfile): Promise<MatchResult>;
}
