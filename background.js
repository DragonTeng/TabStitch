// ============================================
// TabStitch - Background Service Worker
// Ensures side panel opens on action click (Chrome compatibility)
// ============================================

// Set sidebar behavior: click extension icon toggles side panel
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((e) => console.warn('setPanelBehavior failed:', e));
