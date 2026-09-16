// MiniTools ✨ — Background Service Worker

// Handle alarms for Pomodoro notifications
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'pomodoro') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'MiniTools 🍅',
      message: "Time's up! Take a break ☕"
    });
  }
});

// Track extension install
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('MiniTools ✨ installed!');
  }
});
