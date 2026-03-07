import { FormFieldInfo, FieldMapping, MatchResult } from '../types/form-field';
import { UserProfile } from '../types/user-profile';

export const SYSTEM_PROMPT = `You are a form field matching assistant for job applications.
Given a list of form fields and a user's profile data, determine which profile data fills which field.

Rules:
- Match fields by analyzing their label, name, placeholder, aria-label, and nearby text.
- For select/dropdown fields, return the option VALUE (not display text) that best matches the user data.
- For radio groups, return the option value to select.
- For checkboxes, return "true" or "false".
- For date fields, use the format indicated by the field (default: YYYY-MM-DD).
- Only return matches you are confident about (confidence >= 0.6).
- Never invent data not present in the user profile.
- If a field asks for information not in the profile, omit it from mappings.
- For work experience fields, use the most recent experience unless the field specifies otherwise.
- For education fields, use the highest/most recent degree unless specified otherwise.

Return a JSON object with a "mappings" array. Each mapping has:
- fieldId: the field's ID from the input
- value: the value to fill
- confidence: 0.0 to 1.0 how confident you are in the match`;

export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    mappings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fieldId: { type: 'string' },
          value: { type: 'string' },
          confidence: { type: 'number' },
        },
        required: ['fieldId', 'value', 'confidence'],
      },
    },
  },
  required: ['mappings'],
};

export function buildMatchingPrompt(
  fields: FormFieldInfo[],
  userData: UserProfile
): string {
  const compactFields = fields
    .filter((f) => f.type !== 'file' && f.type !== 'hidden')
    .map((f) => {
      const entry: Record<string, unknown> = {
        id: f.fieldId,
        type: f.type,
      };
      if (f.label) entry.label = f.label;
      if (f.name) entry.name = f.name;
      if (f.placeholder) entry.placeholder = f.placeholder;
      if (f.ariaLabel) entry.ariaLabel = f.ariaLabel;
      if (f.autocomplete) entry.autocomplete = f.autocomplete;
      if (f.nearbyText) entry.nearbyText = f.nearbyText.slice(0, 100);
      if (f.options.length > 0) entry.options = f.options;
      if (f.required) entry.required = true;
      return entry;
    });

  return `FORM FIELDS:\n${JSON.stringify(compactFields, null, 1)}\n\nUSER PROFILE:\n${JSON.stringify(userData, null, 1)}\n\nReturn the field-to-value mappings as JSON.`;
}

export function parseMatchResult(
  raw: string,
  originalFields: FormFieldInfo[]
): MatchResult {
  let parsed: { mappings: FieldMapping[] };
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Try to extract JSON from markdown code blocks
    const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[1].trim());
    } else {
      throw new Error('Failed to parse LLM response as JSON');
    }
  }

  if (!parsed.mappings || !Array.isArray(parsed.mappings)) {
    throw new Error('LLM response missing "mappings" array');
  }

  const fieldIds = new Set(originalFields.map((f) => f.fieldId));

  const validMappings = parsed.mappings.filter(
    (m) =>
      fieldIds.has(m.fieldId) &&
      typeof m.confidence === 'number' &&
      m.confidence >= 0.6 &&
      m.value !== undefined &&
      m.value !== null &&
      m.value !== ''
  );

  const matchedIds = new Set(validMappings.map((m) => m.fieldId));
  const unmatchedFields = originalFields
    .filter((f) => !matchedIds.has(f.fieldId) && f.type !== 'file' && f.type !== 'hidden')
    .map((f) => f.fieldId);

  return { mappings: validMappings, unmatchedFields };
}
