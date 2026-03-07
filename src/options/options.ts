import { UserProfile, createEmptyProfile } from '../types/user-profile';
import {
  getUserProfile,
  saveUserProfile,
  getSettings,
  saveSettings,
  ExtensionSettings,
} from '../shared/storage';

document.addEventListener('DOMContentLoaded', async () => {
  // Tab switching
  const tabs = document.querySelectorAll<HTMLButtonElement>('.tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab!;
      document.getElementById(`tab-${target}`)!.classList.add('active');
    });
  });

  // Load existing data
  const profile = (await getUserProfile()) || createEmptyProfile();
  const settings = await getSettings();

  populateProfile(profile);
  populateSettings(settings);
  checkChromeAI();

  // Add buttons
  document.getElementById('add-experience')!.addEventListener('click', () => {
    appendExperienceEntry();
  });
  document.getElementById('add-education')!.addEventListener('click', () => {
    appendEducationEntry();
  });
  document.getElementById('add-language')!.addEventListener('click', () => {
    appendLanguageEntry();
  });
  document.getElementById('add-certification')!.addEventListener('click', () => {
    appendCertificationEntry();
  });
  document.getElementById('add-custom-field')!.addEventListener('click', () => {
    appendCustomFieldEntry();
  });

  // Save profile
  document.getElementById('save-profile')!.addEventListener('click', async () => {
    const collected = collectProfile();
    await saveUserProfile(collected);
    flashSaveStatus('save-status', 'Profile saved!');
  });

  // Save settings
  document.getElementById('save-settings')!.addEventListener('click', async () => {
    const s: Partial<ExtensionSettings> = {
      preferChromeAI: (document.getElementById('preferChromeAI') as HTMLInputElement).checked,
      cloudApiEndpoint: (document.getElementById('cloudApiEndpoint') as HTMLInputElement).value,
      cloudApiKey: (document.getElementById('cloudApiKey') as HTMLInputElement).value,
      cloudModel: (document.getElementById('cloudModel') as HTMLInputElement).value || 'gpt-4o-mini',
    };
    await saveSettings(s);
    flashSaveStatus('settings-save-status', 'Settings saved!');
  });
});

// --- Populate ---

function populateProfile(p: UserProfile) {
  setVal('firstName', p.personal.firstName);
  setVal('lastName', p.personal.lastName);
  setVal('email', p.personal.email);
  setVal('phone', p.personal.phone);
  setVal('linkedIn', p.personal.linkedIn);
  setVal('website', p.personal.website);
  setVal('github', p.personal.github);
  setVal('street', p.personal.address.street);
  setVal('city', p.personal.address.city);
  setVal('state', p.personal.address.state);
  setVal('zipCode', p.personal.address.zipCode);
  setVal('country', p.personal.address.country);
  setVal('summary', p.summary);
  setVal('skills', p.skills.join(', '));

  setCheck('authorized', p.workAuthorization.authorized);
  setCheck('requireSponsorship', p.workAuthorization.requireSponsorship);
  setVal('visaStatus', p.workAuthorization.visaStatus);

  setVal('gender', p.demographics.gender);
  setVal('ethnicity', p.demographics.ethnicity);
  setVal('veteranStatus', p.demographics.veteranStatus);
  setVal('disabilityStatus', p.demographics.disabilityStatus);

  p.workExperience.forEach((exp) => appendExperienceEntry(exp));
  p.education.forEach((edu) => appendEducationEntry(edu));
  p.languages.forEach((lang) => appendLanguageEntry(lang));
  p.certifications.forEach((cert) => appendCertificationEntry(cert));
  Object.entries(p.customFields).forEach(([key, val]) => appendCustomFieldEntry(key, val));
}

function populateSettings(s: ExtensionSettings) {
  (document.getElementById('preferChromeAI') as HTMLInputElement).checked = s.preferChromeAI;
  setVal('cloudApiEndpoint', s.cloudApiEndpoint);
  setVal('cloudApiKey', s.cloudApiKey);
  setVal('cloudModel', s.cloudModel);
}

// --- Collect ---

function collectProfile(): UserProfile {
  return {
    personal: {
      firstName: getVal('firstName'),
      lastName: getVal('lastName'),
      email: getVal('email'),
      phone: getVal('phone'),
      linkedIn: getVal('linkedIn'),
      website: getVal('website'),
      github: getVal('github'),
      address: {
        street: getVal('street'),
        city: getVal('city'),
        state: getVal('state'),
        zipCode: getVal('zipCode'),
        country: getVal('country'),
      },
    },
    summary: getVal('summary'),
    skills: getVal('skills')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    workExperience: collectEntries('experience-list', (entry) => ({
      company: entryVal(entry, 'company'),
      title: entryVal(entry, 'title'),
      location: entryVal(entry, 'location'),
      startDate: entryVal(entry, 'startDate'),
      endDate: entryVal(entry, 'endDate'),
      current: entryCheck(entry, 'current'),
      description: entryVal(entry, 'description'),
    })),
    education: collectEntries('education-list', (entry) => ({
      institution: entryVal(entry, 'institution'),
      degree: entryVal(entry, 'degree'),
      field: entryVal(entry, 'field'),
      location: entryVal(entry, 'eduLocation'),
      startDate: entryVal(entry, 'eduStartDate'),
      endDate: entryVal(entry, 'eduEndDate'),
      gpa: entryVal(entry, 'gpa'),
    })),
    languages: collectEntries('languages-list', (entry) => ({
      language: entryVal(entry, 'language'),
      proficiency: entryVal(entry, 'proficiency') as any || 'Intermediate',
    })),
    certifications: collectEntries('certifications-list', (entry) => ({
      name: entryVal(entry, 'certName'),
      issuer: entryVal(entry, 'certIssuer'),
      date: entryVal(entry, 'certDate'),
    })),
    workAuthorization: {
      authorized: getCheck('authorized'),
      requireSponsorship: getCheck('requireSponsorship'),
      visaStatus: getVal('visaStatus'),
    },
    demographics: {
      gender: getVal('gender'),
      ethnicity: getVal('ethnicity'),
      veteranStatus: getVal('veteranStatus'),
      disabilityStatus: getVal('disabilityStatus'),
    },
    customFields: collectCustomFields(),
  };
}

// --- Dynamic Entry Builders ---

function appendExperienceEntry(data?: { company?: string; title?: string; location?: string; startDate?: string; endDate?: string; current?: boolean; description?: string }) {
  const container = document.getElementById('experience-list')!;
  const entry = createEntry('Experience', `
    <div class="form-grid">
      <div class="form-group">
        <label>Company</label>
        <input type="text" data-field="company" value="${esc(data?.company)}">
      </div>
      <div class="form-group">
        <label>Job Title</label>
        <input type="text" data-field="title" value="${esc(data?.title)}">
      </div>
      <div class="form-group">
        <label>Location</label>
        <input type="text" data-field="location" value="${esc(data?.location)}">
      </div>
      <div class="form-group">
        <label>Start Date</label>
        <input type="month" data-field="startDate" value="${esc(data?.startDate)}">
      </div>
      <div class="form-group">
        <label>End Date</label>
        <input type="month" data-field="endDate" value="${esc(data?.endDate)}">
      </div>
      <div class="form-group">
        <label class="checkbox-label">
          <input type="checkbox" data-field="current" ${data?.current ? 'checked' : ''}>
          Currently working here
        </label>
      </div>
      <div class="form-group full-width">
        <label>Description</label>
        <textarea data-field="description" rows="3">${esc(data?.description)}</textarea>
      </div>
    </div>
  `);
  container.appendChild(entry);
}

function appendEducationEntry(data?: { institution?: string; degree?: string; field?: string; location?: string; startDate?: string; endDate?: string; gpa?: string }) {
  const container = document.getElementById('education-list')!;
  const entry = createEntry('Education', `
    <div class="form-grid">
      <div class="form-group">
        <label>Institution</label>
        <input type="text" data-field="institution" value="${esc(data?.institution)}">
      </div>
      <div class="form-group">
        <label>Degree</label>
        <input type="text" data-field="degree" value="${esc(data?.degree)}" placeholder="e.g., Bachelor of Science">
      </div>
      <div class="form-group">
        <label>Field of Study</label>
        <input type="text" data-field="field" value="${esc(data?.field)}">
      </div>
      <div class="form-group">
        <label>Location</label>
        <input type="text" data-field="eduLocation" value="${esc(data?.location)}">
      </div>
      <div class="form-group">
        <label>Start Date</label>
        <input type="month" data-field="eduStartDate" value="${esc(data?.startDate)}">
      </div>
      <div class="form-group">
        <label>End Date</label>
        <input type="month" data-field="eduEndDate" value="${esc(data?.endDate)}">
      </div>
      <div class="form-group">
        <label>GPA</label>
        <input type="text" data-field="gpa" value="${esc(data?.gpa)}" placeholder="3.8/4.0">
      </div>
    </div>
  `);
  container.appendChild(entry);
}

function appendLanguageEntry(data?: { language?: string; proficiency?: string }) {
  const container = document.getElementById('languages-list')!;
  const prof = data?.proficiency || '';
  const entry = createEntry('Language', `
    <div class="form-grid">
      <div class="form-group">
        <label>Language</label>
        <input type="text" data-field="language" value="${esc(data?.language)}">
      </div>
      <div class="form-group">
        <label>Proficiency</label>
        <select data-field="proficiency">
          <option value="Native" ${prof === 'Native' ? 'selected' : ''}>Native</option>
          <option value="Fluent" ${prof === 'Fluent' ? 'selected' : ''}>Fluent</option>
          <option value="Advanced" ${prof === 'Advanced' ? 'selected' : ''}>Advanced</option>
          <option value="Intermediate" ${prof === 'Intermediate' ? 'selected' : ''}>Intermediate</option>
          <option value="Basic" ${prof === 'Basic' ? 'selected' : ''}>Basic</option>
        </select>
      </div>
    </div>
  `);
  container.appendChild(entry);
}

function appendCertificationEntry(data?: { name?: string; issuer?: string; date?: string }) {
  const container = document.getElementById('certifications-list')!;
  const entry = createEntry('Certification', `
    <div class="form-grid">
      <div class="form-group">
        <label>Name</label>
        <input type="text" data-field="certName" value="${esc(data?.name)}">
      </div>
      <div class="form-group">
        <label>Issuer</label>
        <input type="text" data-field="certIssuer" value="${esc(data?.issuer)}">
      </div>
      <div class="form-group">
        <label>Date</label>
        <input type="month" data-field="certDate" value="${esc(data?.date)}">
      </div>
    </div>
  `);
  container.appendChild(entry);
}

function appendCustomFieldEntry(key?: string, value?: string) {
  const container = document.getElementById('custom-fields-list')!;
  const entry = createEntry('Field', `
    <div class="form-grid">
      <div class="form-group">
        <label>Field Name</label>
        <input type="text" data-field="customKey" value="${esc(key)}" placeholder="e.g., Salary Expectation">
      </div>
      <div class="form-group">
        <label>Value</label>
        <input type="text" data-field="customValue" value="${esc(value)}" placeholder="e.g., $120,000">
      </div>
    </div>
  `);
  container.appendChild(entry);
}

// --- Helpers ---

function createEntry(title: string, html: string): HTMLDivElement {
  const div = document.createElement('div');
  div.className = 'entry';
  div.innerHTML = `
    <div class="entry-header">
      <h3>${title}</h3>
      <button class="btn-remove">Remove</button>
    </div>
    ${html}
  `;
  div.querySelector('.btn-remove')!.addEventListener('click', () => div.remove());
  return div;
}

function collectEntries<T>(containerId: string, mapper: (el: HTMLElement) => T): T[] {
  const container = document.getElementById(containerId)!;
  const entries = container.querySelectorAll<HTMLElement>('.entry');
  return Array.from(entries).map(mapper);
}

function collectCustomFields(): Record<string, string> {
  const result: Record<string, string> = {};
  const entries = document.querySelectorAll('#custom-fields-list .entry');
  entries.forEach((entry) => {
    const key = (entry.querySelector('[data-field="customKey"]') as HTMLInputElement)?.value?.trim();
    const val = (entry.querySelector('[data-field="customValue"]') as HTMLInputElement)?.value?.trim();
    if (key) result[key] = val;
  });
  return result;
}

function entryVal(entry: HTMLElement, field: string): string {
  return (entry.querySelector(`[data-field="${field}"]`) as HTMLInputElement)?.value?.trim() || '';
}

function entryCheck(entry: HTMLElement, field: string): boolean {
  return (entry.querySelector(`[data-field="${field}"]`) as HTMLInputElement)?.checked || false;
}

function setVal(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;
  if (el) el.value = value || '';
}

function getVal(id: string): string {
  return ((document.getElementById(id) as HTMLInputElement)?.value || '').trim();
}

function setCheck(id: string, value: boolean) {
  const el = document.getElementById(id) as HTMLInputElement;
  if (el) el.checked = value;
}

function getCheck(id: string): boolean {
  return (document.getElementById(id) as HTMLInputElement)?.checked || false;
}

function esc(value?: string): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function flashSaveStatus(elementId: string, message: string) {
  const el = document.getElementById(elementId)!;
  el.textContent = message;
  setTimeout(() => {
    el.textContent = '';
  }, 3000);
}

async function checkChromeAI() {
  const statusEl = document.getElementById('chrome-ai-status')!;
  statusEl.textContent = 'Checking Chrome AI availability...';
  statusEl.className = 'ai-status checking';

  try {
    if (typeof LanguageModel === 'undefined') {
      statusEl.textContent = 'Chrome AI not available in this browser. Use a cloud API instead.';
      statusEl.className = 'ai-status unavailable';
      return;
    }

    const availability = await LanguageModel.availability();
    if (availability === 'available') {
      statusEl.textContent = 'Chrome AI is available and ready.';
      statusEl.className = 'ai-status available';
    } else if (availability === 'downloading') {
      statusEl.textContent = 'Chrome AI model is downloading...';
      statusEl.className = 'ai-status checking';
    } else {
      statusEl.textContent = 'Chrome AI is not available on this device. Use a cloud API instead.';
      statusEl.className = 'ai-status unavailable';
    }
  } catch {
    statusEl.textContent = 'Could not check Chrome AI status. Use a cloud API instead.';
    statusEl.className = 'ai-status unavailable';
  }
}
