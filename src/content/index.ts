import { extractFormFields } from './extract-fields';
import { fillFormFields } from './fill-fields';
import { BackgroundToContentMessage } from '../types/messages';

(() => {
  // Guard against double injection
  if ((window as any).__autoFormFillerInjected) return;
  (window as any).__autoFormFillerInjected = true;

  chrome.runtime.onMessage.addListener(
    (
      message: BackgroundToContentMessage,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (response: any) => void
    ) => {
      if (message.type === 'EXTRACT_FIELDS') {
        try {
          const fields = extractFormFields();
          sendResponse({ type: 'FIELDS_EXTRACTED', fields });
        } catch (e) {
          sendResponse({ type: 'ERROR', error: (e as Error).message });
        }
        return true;
      }

      if (message.type === 'FILL_FIELDS') {
        try {
          const result = fillFormFields(message.mappings);
          sendResponse({ type: 'FILL_COMPLETE', ...result });
        } catch (e) {
          sendResponse({ type: 'ERROR', error: (e as Error).message });
        }
        return true;
      }
    }
  );
})();
