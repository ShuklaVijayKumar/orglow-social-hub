// Open the side panel when the extension icon is clicked
chrome.action.onClicked.addListener(async (tab) => {
  await chrome.sidePanel.open({ windowId: tab.windowId });
  if (tab.url) {
    await chrome.storage.session.set({ pendingUrl: tab.url });
  }
});

// Track the active tab URL so the sidepanel stays in sync as the user browses
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.url) {
      await chrome.storage.session.set({ pendingUrl: tab.url });
    }
  } catch (_) {}
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab?.id === tabId) {
      await chrome.storage.session.set({ pendingUrl: tab.url });
    }
  }
});
