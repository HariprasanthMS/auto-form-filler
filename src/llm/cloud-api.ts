import { LLMProvider } from './provider';
import { FormFieldInfo, MatchResult } from '../types/form-field';
import { UserProfile } from '../types/user-profile';
import {
  SYSTEM_PROMPT,
  buildMatchingPrompt,
  parseMatchResult,
} from '../shared/prompts';

/**
 * OpenAI-compatible REST API provider.
 * Works with: OpenAI, Azure OpenAI, Groq, Together AI, Ollama, LM Studio,
 * and any provider implementing the /v1/chat/completions format.
 */
export class CloudAPIProvider implements LLMProvider {
  readonly name = 'Cloud API';

  constructor(
    private apiKey: string,
    private endpoint: string,
    private model: string
  ) {}

  async isAvailable(): Promise<boolean> {
    return !!(this.apiKey && this.endpoint);
  }

  async matchFields(
    formFields: FormFieldInfo[],
    userData: UserProfile
  ): Promise<MatchResult> {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildMatchingPrompt(formFields, userData) },
        ],
        temperature: 0.1,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Cloud API error ${response.status}: ${text}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('Cloud API returned empty response');
    }

    return parseMatchResult(content, formFields);
  }
}
