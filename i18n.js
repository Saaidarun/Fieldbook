import tamil from './ta.js';

const preferenceKey = 'fieldbook.language';
function preferredLanguage() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved === 'ta' || saved === 'en') return saved;
  } catch {
    // The interface can still be used when a browser blocks preference storage.
  }
  return /^ta(?:-|$)/i.test(globalThis.navigator?.language || '') ? 'ta' : 'en';
}

let current = preferredLanguage();
export const language = () => current;
export const locale = () => current === 'ta' ? 'ta-IN' : 'en-IN';

export function setLanguage(value) {
  if (value !== 'ta' && value !== 'en') return;
  current = value;
  try { localStorage.setItem(preferenceKey, value); } catch { /* Keep the choice for this visit. */ }
}

export function t(message, values) {
  const copy = current === 'ta' && Object.hasOwn(tamil, message) ? tamil[message] : message;
  if (!values) return copy;
  return copy.replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(values, key) ? values[key] : match);
}
