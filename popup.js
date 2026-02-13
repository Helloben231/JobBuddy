const platformNode = document.getElementById("platform");
const saveFieldButton = document.getElementById("saveField");
const scanFieldsButton = document.getElementById("scanFields");
const saveApiUrlButton = document.getElementById("saveApiUrl");
const syncSharedProfileButton = document.getElementById("syncSharedProfile");
const fieldLabelInput = document.getElementById("fieldLabel");
const fieldSelectorInput = document.getElementById("fieldSelector");
const fieldValueInput = document.getElementById("fieldValue");
const apiBaseUrlInput = document.getElementById("apiBaseUrl");
const detectedFieldsList = document.getElementById("detectedFields");
const savedFieldsList = document.getElementById("savedFields");
const syncStatusNode = document.getElementById("syncStatus");

let activeTabId = null;
let activePlatform = "unknown";

function renderFieldList(listNode, fields) {
  listNode.innerHTML = "";
  if (!fields.length) {
    const item = document.createElement("li");
    item.textContent = "None";
    listNode.appendChild(item);
    return;
  }

  fields.forEach((field) => {
    const item = document.createElement("li");
    item.textContent = `${field.label} → ${field.selector}${field.value ? ` = ${field.value}` : ""}`;
    listNode.appendChild(item);
  });
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function refreshSavedFields() {
  if (activePlatform === "unknown") {
    renderFieldList(savedFieldsList, []);
    return;
  }

  const profile = await chrome.runtime.sendMessage({
    type: "GET_PROFILE_FOR_PLATFORM",
    platform: activePlatform
  });

  renderFieldList(savedFieldsList, profile.fields || []);
}

async function loadApiBaseUrl() {
  const data = await chrome.storage.sync.get("apiBaseUrl");
  apiBaseUrlInput.value = data.apiBaseUrl || "";
}

async function bootstrap() {
  const tab = await getActiveTab();
  activeTabId = tab?.id;

  const platformResponse = await chrome.runtime.sendMessage({
    type: "DETECT_PLATFORM",
    url: tab?.url || ""
  });

  activePlatform = platformResponse.platform;
  platformNode.textContent = activePlatform;

  await loadApiBaseUrl();
  await refreshSavedFields();
}

scanFieldsButton.addEventListener("click", async () => {
  if (!activeTabId) {
    return;
  }

  let response;
  try {
    response = await chrome.tabs.sendMessage(activeTabId, { type: "SCAN_FIELDS" });
  } catch (_error) {
    syncStatusNode.textContent = "Cannot scan this page. Open an application form on Ashby, Greenhouse, Workday, or LinkedIn.";
    renderFieldList(detectedFieldsList, []);
    return;
  }

  renderFieldList(detectedFieldsList, response?.fields || []);

  if (!(response?.fields || []).length) {
    syncStatusNode.textContent = "No fillable fields found. Open the actual application form (not the marketing careers page).";
  }

  if ((response?.fields || []).length) {
    const first = response.fields[0];
    fieldLabelInput.value = first.label;
    fieldSelectorInput.value = first.selector;
  }
});

saveFieldButton.addEventListener("click", async () => {
  if (activePlatform === "unknown") {
    syncStatusNode.textContent = "Unsupported site. Open Ashby, Greenhouse, Workday, or LinkedIn.";
    return;
  }

  const payload = {
    platform: activePlatform,
    label: fieldLabelInput.value.trim(),
    selector: fieldSelectorInput.value.trim(),
    value: fieldValueInput.value
  };

  if (!payload.label || !payload.selector) {
    syncStatusNode.textContent = "Label and selector are required.";
    return;
  }

  const result = await chrome.runtime.sendMessage({ type: "ADD_FIELD", payload });
  syncStatusNode.textContent = result?.serverResult?.ok
    ? "Saved locally + posted to server profile."
    : "Saved locally. Server sync pending.";

  await refreshSavedFields();
});

saveApiUrlButton.addEventListener("click", async () => {
  const apiBaseUrl = apiBaseUrlInput.value.trim();
  await chrome.runtime.sendMessage({ type: "SAVE_API_BASE_URL", apiBaseUrl });
  syncStatusNode.textContent = "API URL saved.";
});

syncSharedProfileButton.addEventListener("click", async () => {
  const result = await chrome.runtime.sendMessage({ type: "SYNC_SHARED_PROFILE" });

  if (result.ok) {
    syncStatusNode.textContent = "Shared profile synced.";
    await refreshSavedFields();
    return;
  }

  if (result.skipped) {
    syncStatusNode.textContent = "Set API URL first to sync shared profile.";
    return;
  }

  syncStatusNode.textContent = "Sync failed. Check API URL and server status.";
});

bootstrap();
