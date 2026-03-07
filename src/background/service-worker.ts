import { getProvider } from '../llm/provider-factory';
import { getUserProfile } from '../shared/storage';
import { StatusResponse } from '../types/messages';

const tabState = new Map<number, StatusResponse>();

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'START_AUTOFILL') {
    handleAutofill()
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ state: 'error', message: err.message } as StatusResponse)
      );
    return true;
  }

  if (message.type === 'GET_STATUS') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      sendResponse(
        tabId
          ? tabState.get(tabId) || { state: 'idle', message: '' }
          : { state: 'idle', message: '' }
      );
    });
    return true;
  }

  if (message.type === 'GET_PROFILE_EXISTS') {
    getUserProfile().then((profile) => {
      sendResponse({ exists: !!profile?.personal?.firstName });
    });
    return true;
  }
});

async function handleAutofill(): Promise<StatusResponse> {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!tab?.id) throw new Error('No active tab');
  const tabId = tab.id;

  // Check user profile exists
  const userProfile = await getUserProfile();
  if (!userProfile?.personal?.firstName) {
    return {
      state: 'error',
      message: 'Please set up your profile first. Click Settings below.',
    };
  }

  // Inject content script
  updateState(tabId, 'extracting', 'Scanning form fields...');
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['dist/content.js'],
  });

  // Extract fields
  const extractResponse = await chrome.tabs.sendMessage(tabId, {
    type: 'EXTRACT_FIELDS',
  });

  if (extractResponse?.type === 'ERROR') {
    return { state: 'error', message: extractResponse.error };
  }

  if (!extractResponse?.fields?.length) {
    return { state: 'error', message: 'No form fields found on this page.' };
  }

  const fieldCount = extractResponse.fields.length;
  updateState(tabId, 'matching', `Matching ${fieldCount} fields with AI...`);

  // Get LLM provider and match fields
  const provider = await getProvider();
  const matchResult = await provider.matchFields(
    extractResponse.fields,
    userProfile
  );

  if (!matchResult.mappings.length) {
    return {
      state: 'done',
      message: 'Could not match any fields to your profile data.',
      filled: 0,
      skipped: fieldCount,
    };
  }

  // Fill fields
  updateState(
    tabId,
    'filling',
    `Filling ${matchResult.mappings.length} fields...`
  );
  const fillResponse = await chrome.tabs.sendMessage(tabId, {
    type: 'FILL_FIELDS',
    mappings: matchResult.mappings,
  });

  if (fillResponse?.type === 'ERROR') {
    return { state: 'error', message: fillResponse.error };
  }

  const result: StatusResponse = {
    state: 'done',
    message: `Filled ${fillResponse.filled} fields. ${fillResponse.skipped} skipped.`,
    filled: fillResponse.filled,
    skipped: fillResponse.skipped,
  };
  updateState(tabId, result.state, result.message);
  return result;
}

function updateState(
  tabId: number,
  state: StatusResponse['state'],
  message: string
) {
  tabState.set(tabId, { state, message });
}
