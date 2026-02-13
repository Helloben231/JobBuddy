# JobBuddy Chrome Extension (MVP)

Chrome extension that:

- Detects Ashby, Greenhouse, Workday, and LinkedIn job application pages.
- Scans visible input fields on those pages.
- Autofills matching fields using values stored in `chrome.storage.sync`.
- Lets users add new label/selector/value mappings from the popup.
- Pushes user-added mappings to a server endpoint so shared profile data can help all users.

## Load extension

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.

## Server integration contract

Configure API URL in popup (for example `https://api.jobbuddy.dev`).

Expected endpoints:

- `GET /api/profile`
  - Response shape:

    ```json
    {
      "platforms": {
        "ashby": [{ "label": "First Name", "selector": "#first_name", "value": "Jane" }],
        "greenhouse": [],
        "workday": [],
        "linkedin": []
      }
    }
    ```

- `POST /api/fields`
  - Request body shape:

    ```json
    {
      "platform": "greenhouse",
      "label": "Email",
      "selector": "input[name=\"email\"]",
      "value": "jane@example.com"
    }
    ```

## Notes

- Shared profile data and user-specific data are merged during autofill.
- All local data is stored with `chrome.storage.sync`.
- If no API URL is configured, extension still works with local sync data.
