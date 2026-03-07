document.addEventListener('DOMContentLoaded', async () => {
  const btnFill = document.getElementById('btn-fill') as HTMLButtonElement;
  const btnFillText = document.getElementById('btn-fill-text')!;
  const btnFillSpinner = document.getElementById('btn-fill-spinner')!;
  const statusDiv = document.getElementById('status')!;
  const noProfile = document.getElementById('no-profile')!;
  const mainView = document.getElementById('main-view')!;

  // Check if profile exists
  const response = await chrome.runtime.sendMessage({
    type: 'GET_PROFILE_EXISTS',
  });
  if (!response?.exists) {
    noProfile.style.display = 'block';
    mainView.style.display = 'none';
    document.getElementById('btn-setup')!.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
  }

  btnFill.addEventListener('click', async () => {
    btnFill.disabled = true;
    btnFillText.textContent = 'Working...';
    btnFillSpinner.style.display = 'inline-block';
    showStatus('Scanning page...', 'progress');

    try {
      const result = await chrome.runtime.sendMessage({
        type: 'START_AUTOFILL',
      });

      if (result.state === 'error') {
        showStatus(result.message, 'error');
      } else {
        showStatus(result.message, 'success');
      }
    } catch (e) {
      showStatus(`Error: ${(e as Error).message}`, 'error');
    } finally {
      btnFill.disabled = false;
      btnFillText.textContent = 'Auto-fill This Page';
      btnFillSpinner.style.display = 'none';
    }
  });

  // Settings link
  document.getElementById('link-settings')!.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  function showStatus(
    message: string,
    type: 'success' | 'error' | 'progress'
  ) {
    statusDiv.textContent = message;
    statusDiv.className = `status visible ${type}`;
  }
});
