import { LLMProvider } from './provider';
import { FormFieldInfo, MatchResult } from '../types/form-field';
import { UserProfile } from '../types/user-profile';
import {
  SYSTEM_PROMPT,
  RESPONSE_SCHEMA,
  buildMatchingPrompt,
  parseMatchResult,
} from '../shared/prompts';

export class ChromeAIProvider implements LLMProvider {
  readonly name = 'Chrome AI (Gemini Nano)';

  async isAvailable(): Promise<boolean> {
    if (typeof LanguageModel === 'undefined') return false;

    try {
      const availability = await LanguageModel.availability();
      return availability !== 'unavailable';
    } catch {
      return false;
    }
  }

  async matchFields(
    formFields: FormFieldInfo[],
    userData: UserProfile
  ): Promise<MatchResult> {
    const session = await LanguageModel.create({
      initialPrompts: [{ role: 'system', content: SYSTEM_PROMPT }],
      temperature: 0.1,
      topK: 1,
    });

    try {
      const userPrompt = buildMatchingPrompt(formFields, userData);

      const result = await session.prompt(userPrompt, {
        responseConstraint: RESPONSE_SCHEMA,
      });

      return parseMatchResult(result, formFields);
    } finally {
      session.destroy();
    }
  }
}
