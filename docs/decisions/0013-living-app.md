# 0013 The living app

Date: 2026-12-24. Status: accepted (asked for by the owner in task 016).

## Decision

- One WebGL2 star, `livingStar()` copied unchanged from the approved design, on one canvas behind every page, the login page included. It is provided in `App.tsx`, above `AppShell`, so it carries on from login into the app.
- Pages offer it a place with `data-star-seat`. Without WebGL2, if the context is lost, or in the light theme (the canvas is an opaque night sky), pages show the flat star as before.
- Only one page is drawn at a time. A swipe moves that page with the finger and the next one arrives on release.
- A task's sign comes from fixed words in its title and then its project name. Nothing is stored.
- This replaces the strip above the tab bar and the dragging from 013b. The two dragging tests went with the code.
- The More drawer became a page at `/more`.

## Upstream files edited

- `apps/web/src/App.tsx`: the star around every screen, and the `/more` route.
- `apps/web/src/components/AppShell.tsx`: page movement, Back button, tab bar, More page in place of the drawer.
- `apps/web/src/pages/TodayPage.tsx`, `TasksPage.tsx`: the star's seat, the burning row, rows sliding up.
- `apps/web/src/pages/ChatPage.tsx`, `LoginPage.tsx`: the star's place.
