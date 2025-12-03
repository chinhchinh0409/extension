chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "cropRedesign",
    title: "Crop & redesign with AI",
    contexts: ["image"]
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "cropRedesign") {
    const imageUrl = info.srcUrl;
    chrome.tabs.create({
      url: `interface.html?imageUrl=${encodeURIComponent(imageUrl)}`
    });
  }
});
