import { UserProfile } from '../types/user-profile';

export interface ExtensionSettings {
  preferChromeAI: boolean;
  cloudApiEndpoint: string;
  cloudApiKey: string;
  cloudModel: string;
}

const DEFAULT_SETTINGS: ExtensionSettings = {
  preferChromeAI: true,
  cloudApiEndpoint: '',
  cloudApiKey: '',
  cloudModel: 'gpt-4o-mini',
};

export async function getUserProfile(): Promise<UserProfile | null> {
  const result = await chrome.storage.local.get('userProfile');
  return result.userProfile || null;
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  await chrome.storage.local.set({ userProfile: profile });
}

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(result.settings || {}) };
}

export async function saveSettings(settings: Partial<ExtensionSettings>): Promise<void> {
  const current = await getSettings();
  await chrome.storage.local.set({ settings: { ...current, ...settings } });
}
