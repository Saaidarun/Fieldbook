import {t} from './i18n.js';
let installPrompt = null;
let offlineState = 'preparing';
const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

const statusMessages = {
  ready: 'Ready for offline use on this device.',
  preparing: 'Preparing Fieldbook for offline use…',
  unavailable: 'Offline setup is unavailable. Open Fieldbook online in Safari or Chrome and try again.'
};

function updateOfflineState(state) {
  offlineState = state;
  const label = document.querySelector('[data-offline-status]');
  if (label) label.textContent = t(statusMessages[state]);
}

async function prepareOffline() {
  if (!('serviceWorker' in navigator)) {
    updateOfflineState('unavailable');
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'});
    if (registration.active) updateOfflineState('ready');
    const trackInstall = () => {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') updateOfflineState('ready');
        if (worker.state === 'redundant' && !registration.active) updateOfflineState('unavailable');
      });
    };
    trackInstall();
    registration.addEventListener('updatefound', trackInstall);
    await navigator.serviceWorker.ready;
    updateOfflineState('ready');
  } catch {
    updateOfflineState('unavailable');
  }
}

export function startMobile() {
  if (standalone()) document.documentElement.classList.add('app-installed');
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    document.documentElement.classList.add('app-installed');
  });
  prepareOffline();
  window.addEventListener('online', () => {
    if (offlineState === 'unavailable') prepareOffline();
  });
}

export function offlineStatus() {
  return '<p class="offline-status" data-offline-status role="status">' + t(statusMessages[offlineState]) + '</p>';
}

export async function showInstall(openModal, toast) {
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') toast('Fieldbook installation requested');
      return;
    } catch {
      // A browser can withdraw a previously offered install prompt.
    }
  }
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  const iPhoneSteps = '<section><h3>iPhone or iPad</h3><p>' + t('Open Fieldbook in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.') + '</p></section>';
  const androidSteps = '<section><h3>Android</h3><p>' + t('Open Fieldbook in Chrome. In the ⋮ menu, choose Install app, Install and create shortcut, or Add to Home screen. Select Install when offered.') + '</p></section>';
  const steps = apple ? iPhoneSteps : android ? androidSteps : androidSteps + iPhoneSteps;
  openModal('Install Fieldbook', '<div class="install-guide">' + steps + offlineStatus() + '</div>');
}
