# web

The installed web app and its service worker.

- It is installed to the iPhone Home Screen. Web Push on iPhone works only for Home Screen web apps, and the permission prompt needs a user tap.
- The service worker only shows notifications today and caches nothing. Offline caching is a later task (phase 6). Do not add it early.
- Keep the mobile bar working at phone width.
- Approval notifications must show exactly what will happen, with Allow and Deny.
- Test push on a real iPhone. Mark that step YOU in the task.
- Put new code under `src/butler/`.
