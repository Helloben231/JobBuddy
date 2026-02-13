const PLATFORM_MATCHERS = [
  { platform: "ashby", regex: /ashbyhq\.com/i },
  { platform: "greenhouse", regex: /greenhouse\.io/i },
  { platform: "workday", regex: /(myworkdayjobs\.com|workday\.com)/i },
  { platform: "linkedin", regex: /linkedin\.com/i }
];

const FILLED_MARKER = "data-jobbuddy-filled";

function detectPlatformFromLocation() {
  const url = window.location.href;
  const matcher = PLATFORM_MATCHERS.find((item) => item.regex.test(url));
  return matcher ? matcher.platform : "unknown";
}

function getLabelForInput(input) {
  const id = input.getAttribute("id");
  if (id) {
    const explicit = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (explicit?.textContent?.trim()) {
      return explicit.textContent.trim();
    }
  }

  const wrappedLabel = input.closest("label");
  if (wrappedLabel?.textContent?.trim()) {
    return wrappedLabel.textContent.trim();
  }

  return input.getAttribute("aria-label") || input.getAttribute("name") || input.getAttribute("placeholder") || "";
}

function getStableSelector(input) {
  if (input.id) {
    return `#${CSS.escape(input.id)}`;
  }

  if (input.name) {
    return `${input.tagName.toLowerCase()}[name="${CSS.escape(input.name)}"]`;
  }

  return `${input.tagName.toLowerCase()}[placeholder="${CSS.escape(input.getAttribute("placeholder") || "")}"]`;
}

function getFillableElements() {
  return [...document.querySelectorAll("input, textarea, select")].filter((element) => {
    const type = (element.getAttribute("type") || "").toLowerCase();
    return type !== "hidden" && type !== "file" && !element.disabled && !element.readOnly;
  });
}

function scanPageFields() {
  const candidates = getFillableElements()
    .map((element) => ({
      label: getLabelForInput(element),
      selector: getStableSelector(element)
    }))
    .filter((item) => item.label && item.selector);

  const unique = new Map();
  candidates.forEach((item) => {
    const key = `${item.label}|${item.selector}`.toLowerCase();
    unique.set(key, item);
  });

  return [...unique.values()];
}

function setElementValue(element, value) {
  if (element.tagName.toLowerCase() === "select") {
    const option = [...element.options].find((item) => item.text.toLowerCase() === String(value).toLowerCase() || item.value.toLowerCase() === String(value).toLowerCase());
    if (option) {
      element.value = option.value;
    }
  } else {
    element.focus();
    element.value = value;
  }

  element.setAttribute(FILLED_MARKER, "true");
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function findBestFieldMatch(profileField, availableElements) {
  const bySelector = availableElements.find((entry) => entry.selector === profileField.selector);
  if (bySelector) {
    return bySelector.element;
  }

  const normalizedLabel = (profileField.label || "").toLowerCase().trim();
  return availableElements.find((entry) => entry.label.toLowerCase().trim() === normalizedLabel)?.element;
}

async function autofillPage() {
  const platform = detectPlatformFromLocation();
  if (platform === "unknown") {
    return;
  }

  const profile = await chrome.runtime.sendMessage({
    type: "GET_PROFILE_FOR_PLATFORM",
    platform
  });

  const availableElements = getFillableElements().map((element) => ({
    element,
    label: getLabelForInput(element),
    selector: getStableSelector(element)
  }));

  for (const field of profile.fields || []) {
    const element = findBestFieldMatch(field, availableElements);
    if (!element || !field.value || element.hasAttribute(FILLED_MARKER) || element.value) {
      continue;
    }

    setElementValue(element, field.value);
  }
}

function setupAutofillWatchers() {
  let previousUrl = window.location.href;

  const observer = new MutationObserver(() => {
    if (window.location.href !== previousUrl) {
      previousUrl = window.location.href;
    }

    autofillPage();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  window.addEventListener("focus", () => {
    autofillPage();
  });

  setInterval(() => {
    if (window.location.href !== previousUrl) {
      previousUrl = window.location.href;
      autofillPage();
    }
  }, 1000);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SCAN_FIELDS") {
    sendResponse({
      platform: detectPlatformFromLocation(),
      fields: scanPageFields()
    });
  }

  return true;
});

autofillPage();
setupAutofillWatchers();
