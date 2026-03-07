import { ChromeAIProvider } from './chrome-ai';
import { CloudAPIProvider } from './cloud-api';
import { LLMProvider } from './provider';
import { getSettings } from '../shared/storage';

/**
 * Selects the best available provider.
 * Strategy: Chrome AI first (free, private, fast), cloud API fallback.
 */
export async function getProvider(): Promise<LLMProvider> {
  const settings = await getSettings();

  // 1. Try Chrome AI (unless user explicitly disabled it)
  if (settings.preferChromeAI !== false) {
    const chromeAI = new ChromeAIProvider();
    if (await chromeAI.isAvailable()) {
      return chromeAI;
    }
  }

  // 2. Fall back to cloud API
  if (settings.cloudApiKey && settings.cloudApiEndpoint) {
    return new CloudAPIProvider(
      settings.cloudApiKey,
      settings.cloudApiEndpoint,
      settings.cloudModel || 'gpt-4o-mini'
    );
  }

  throw new Error(
    'No LLM provider available. Chrome AI is not supported on this device. ' +
      'Please configure a cloud API key in extension settings.'
  );
}
