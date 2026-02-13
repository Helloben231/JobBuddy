const STORAGE_KEYS = {
  SHARED_PROFILE: "sharedProfile",
  USER_FIELDS: "userFields",
  API_BASE_URL: "apiBaseUrl"
};

const PLATFORM_MATCHERS = [
  { platform: "ashby", regex: /ashbyhq\.com/i },
  { platform: "greenhouse", regex: /greenhouse\.io/i },
  { platform: "workday", regex: /(myworkdayjobs\.com|workday\.com)/i },
  { platform: "linkedin", regex: /linkedin\.com/i }
];

function detectPlatform(url = "") {
  const matcher = PLATFORM_MATCHERS.find((item) => item.regex.test(url));
  return matcher ? matcher.platform : "unknown";
}

async function getSyncData(keys) {
  return chrome.storage.sync.get(keys);
}

async function setSyncData(data) {
  return chrome.storage.sync.set(data);
}

async function mergeAndSaveSharedProfile(remoteProfile = {}) {
  const data = await getSyncData(STORAGE_KEYS.SHARED_PROFILE);
  const localProfile = data[STORAGE_KEYS.SHARED_PROFILE] ?? {};
  const merged = { ...localProfile };

  for (const [platform, fields] of Object.entries(remoteProfile)) {
    const current = merged[platform] ?? [];
    const incoming = Array.isArray(fields) ? fields : [];
    const dedupedByKey = new Map();

    [...current, ...incoming].forEach((field) => {
      const key = `${field.label || ""}|${field.selector || ""}`.toLowerCase();
      dedupedByKey.set(key, field);
    });

    merged[platform] = [...dedupedByKey.values()];
  }

  await setSyncData({ [STORAGE_KEYS.SHARED_PROFILE]: merged });
  return merged;
}

async function getMergedProfileForPlatform(platform) {
  const data = await getSyncData([STORAGE_KEYS.SHARED_PROFILE, STORAGE_KEYS.USER_FIELDS]);
  const shared = data[STORAGE_KEYS.SHARED_PROFILE] ?? {};
  const user = data[STORAGE_KEYS.USER_FIELDS] ?? {};

  return {
    platform,
    fields: [...(shared[platform] ?? []), ...(user[platform] ?? [])]
  };
}

async function postFieldToServer(fieldPayload) {
  const data = await getSyncData(STORAGE_KEYS.API_BASE_URL);
  const apiBaseUrl = data[STORAGE_KEYS.API_BASE_URL];

  if (!apiBaseUrl) {
    return { ok: false, skipped: true, reason: "API base URL not configured" };
  }

  try {
    const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/api/fields`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fieldPayload)
    });

    return {
      ok: response.ok,
      status: response.status,
      skipped: false
    };
  } catch (error) {
    return {
      ok: false,
      skipped: false,
      error: error.message
    };
  }
}

async function fetchSharedProfileFromServer() {
  const data = await getSyncData(STORAGE_KEYS.API_BASE_URL);
  const apiBaseUrl = data[STORAGE_KEYS.API_BASE_URL];

  if (!apiBaseUrl) {
    return { ok: false, skipped: true, reason: "API base URL not configured" };
  }

  try {
    const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/api/profile`);

    if (!response.ok) {
      return { ok: false, skipped: false, status: response.status };
    }

    const payload = await response.json();
    const merged = await mergeAndSaveSharedProfile(payload.platforms ?? {});

    return { ok: true, skipped: false, profile: merged };
  } catch (error) {
    return { ok: false, skipped: false, error: error.message };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await fetchSharedProfileFromServer();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case "DETECT_PLATFORM": {
        sendResponse({ platform: detectPlatform(message.url) });
        break;
      }

      case "GET_PROFILE_FOR_PLATFORM": {
        const result = await getMergedProfileForPlatform(message.platform);
        sendResponse(result);
        break;
      }

      case "ADD_FIELD": {
        const { platform, label, selector, value } = message.payload;
        const data = await getSyncData(STORAGE_KEYS.USER_FIELDS);
        const current = data[STORAGE_KEYS.USER_FIELDS] ?? {};
        const next = {
          ...current,
          [platform]: [
            ...(current[platform] ?? []),
            {
              id: crypto.randomUUID(),
              label,
              selector,
              value,
              source: "user"
            }
          ]
        };

        await setSyncData({ [STORAGE_KEYS.USER_FIELDS]: next });
        const serverResult = await postFieldToServer(message.payload);

        sendResponse({ ok: true, serverResult });
        break;
      }

      case "SAVE_API_BASE_URL": {
        await setSyncData({ [STORAGE_KEYS.API_BASE_URL]: message.apiBaseUrl });
        sendResponse({ ok: true });
        break;
      }

      case "SYNC_SHARED_PROFILE": {
        const syncResult = await fetchSharedProfileFromServer();
        sendResponse(syncResult);
        break;
      }

      default:
        sendResponse({ ok: false, error: "Unknown message type" });
    }
  })();

  return true;
});
