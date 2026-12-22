// Route action invocations through chrome.action so Chrome can grant activeTab
// for the intended tab. Opening the side panel is not itself a tab grant.
// Reset the stored panel behaviour when upgrading older unpacked versions.
function useActionHandler() {
  chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:false}).catch(() => {
    console.warn('Check the Portal Copilot toolbar action in Chrome.');
  });
}
chrome.runtime.onInstalled.addListener(useActionHandler);
chrome.runtime.onStartup.addListener(useActionHandler);
chrome.action.onClicked.addListener((tab) => {
  if (typeof tab.windowId !== 'number') return;
  chrome.sidePanel.open({windowId:tab.windowId}).catch(() => {
    console.warn('Activate Portal Copilot from the intended browser window.');
  });
});
