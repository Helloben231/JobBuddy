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
4. Pin the extension so you can quickly open the popup while testing on job pages.

## Live-site testing tips

- Test on the **actual application form page** (the page with form inputs), not a careers landing page.
- For Ashby specifically, URLs like `https://www.ashbyhq.com/careers?...` are often marketing/listing pages and may have zero form fields to fill.
- Use popup **Scan current form**:
  - If it says no fillable fields, click into the role and open the real apply form first.
- Because many ATS flows are single-page apps, this extension also watches for dynamic DOM changes and frame content before autofilling.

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
