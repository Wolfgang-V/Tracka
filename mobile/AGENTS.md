This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Tracka+ — how this folder relates to the web app

This is the phone app for Tracka+. It lives in `mobile/`, beside the web app's
`src/`, and it **shares that code rather than copying it**. `metro.config.js`
adds `../src` to `watchFolders`, so `app/index.jsx` imports the very same
`src/data/routine.js`, `src/lib/core/planNight.js` and
`src/lib/core/routineWindows.js` that the PWA uses, plus `src/data/today.js`
(ticking, completing, what's due, timezone sync), which only this app uses
until the merge (see Branching). There is one copy of the
routine logic, not two.

Three consequences, all of which matter:

1. **Never copy a file out of `../src` into `mobile/`.** If something is needed
   on both, it belongs in `../src` as a pure module (no React, no browser APIs)
   and both sides import it.

2. **Browser-only APIs in shared files break this app silently.** `window`,
   `localStorage`, `document` and `import.meta.env` do not exist in React
   Native. `src/lib/supabase.js` uses `import.meta.env` and `window.location`,
   which is why `metro.config.js` resolves it to `mobile/src/supabase.js`
   instead — a native client backed by AsyncStorage. That redirect is a patch
   for one file, not a pattern to repeat. Keep new shared code clean.

3. **After any web change to `src/data/` or `src/lib/core/`, verify this app
   still bundles:**

   ```bash
   npx expo export --platform android
   ```

   If it bundles, the shared code is still native-safe. If it fails to resolve
   or references a browser global, that web change broke the phone app.

## Branching

Mobile work stays on the `mobile` branch and is **not** merged into `main`
until the phone app is production-ready, so the live PWA is never shipped a
half-finished app.

The branch is purely additive — it adds `mobile/` and new shared files
(`src/data/today.js`) and changes no existing web file — so the eventual merge
is low-risk. To keep it that way:

- Web fixes go to `main` first, so the live site keeps getting them.
- Merge `main` into `mobile` after web changes; never the other way round.
- Don't edit `App.jsx` or other existing web files on this branch.
- Until the merge, the web's tick/complete code in `App.jsx` and
  `src/data/today.js` are two copies of the same rules. A web fix to ticking,
  completing or the time windows on `main` must also be made in
  `src/data/today.js` here.
- At merge time, switch `App.jsx` over to `src/data/today.js` (planToday,
  toggleStep, completeRoutine, syncProfileTimezone) and delete its own copy.
  Commit 5706cc2 on this branch's history has that change ready to reuse.

The risk here is not merge conflicts. It is point 2 above: a web change landing
a browser-only API in a shared file, which nobody notices until the merge.
Merging `main` in regularly and re-running the export is what catches it.

## Routine time windows

Morning can be ticked 4am–2pm, night 5pm–4am, in the user's local time. This is
enforced in three places and all three must agree:

- `src/lib/core/routineWindows.js` — shared pure functions (the UI lock)
- the database — `routine_window_state()`, which rejects out-of-window writes
- `src/data/today.js` — re-checks the window on tap (`toggleStep`,
  `completeRoutine`) and maps the `ROUTINE_WINDOW_*` errors back to the
  shared messages; `app/index.jsx` dims and disables the locked steps

The day rolls over at 4am, not midnight (`localDateString` in
`src/lib/core/planNight.js`). The database applies the same 4-hour shift. If
you change one side of this, change all of them.

Note that the database refuses any backfilled tick (`wrongDay`). Offline
queueing therefore does **not** work today — ticks synced after the local day
rolls over will be rejected. That needs a grace window in the database first.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

`react-native-web` is deliberately not installed — the PWA already covers web,
so the web target is unused. Pressing `w` in `expo start` will fail to bundle;
that is expected, not a bug. Use Expo Go or a development build.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes in this project live in `app/` (not `src/app/`) — every file there is a screen, `_layout.jsx` files define navigators. Keep non-route code in `mobile/src/` or in the shared `../src`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Push notifications do not work in Expo Go on Android. Tracka+ depends heavily on push (six reminder types plus the streak saver), so testing any of it requires a development build.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
