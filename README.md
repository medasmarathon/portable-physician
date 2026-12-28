# Portable Physician

A case companion for physicians, for Android, iOS and the web. It suggests what to ask, test and prescribe next, using only what the facility has, and every suggestion must cite research that the app has looked up.

It supports a physician's judgement. It is not a certified medical device, and nobody has clinically validated its suggestions.

## How it works

1. **Facility**: type or paste the medicines with their strengths (`Amlodipine pill 5mg, pill 10mg`) and the tests it can do, one per line.
2. **Case**: pick the facility, a new or returning patient, and why they are here.
3. **Routine**: three separate actions, each with its own suggestions. *Check patient*, *Tests & procedures* and *Medicines* are never mixed. Record an answer, result or response, then ask for the next step. When another action would tell more, such as a test instead of more questions, the app says so.
4. **Case so far**: the bar at the bottom (a side panel on wide screens) opens the report: what is known, where the diagnosis stands, what each item on screen would tell apart, and what to do next.

## Connecting an AI

Each physician uses their own account. The app has no server.

| | Any AI app, by copy and paste | Claude, directly |
|---|---|---|
| Works with | Any Claude, ChatGPT or Gemini plan with web search | A Claude API key from [platform.claude.com](https://platform.claude.com) |
| Steps | Copy the prompt, paste the reply | None after setup |
| Cost | Covered by the plan | Billed to that key |

There is no "Sign in with Claude" because [Anthropic does not allow](https://code.claude.com/docs/en/legal-and-compliance) other apps to use Claude.ai logins or plan limits. Some Claude plans [include API credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers) that can pay for a key.

## How evidence is enforced

- The AI searches PubMed through the app, and optionally guideline websites.
- A citation is accepted only if the app retrieved that source and the title matches. Retracted papers are dropped.
- A suggestion with no accepted citation goes back for correction. If it still has none, it is held back and listed as such.
- With copy and paste, PubMed citations are checked the same way. Web links cannot be checked, so they are marked as unchecked.
- Medicines are checked in the app against the facility's stock and strengths, and against recorded allergies.

These checks prove that a source exists. They do not prove that it supports the suggestion, so open it and read it.

## Privacy

- **Sent to the AI:** age, sex, weight, history, findings, results, and the facility's lists.
- **Sent to PubMed:** the search terms, such as "pneumonia adult doxycycline", from your device's internet address.
- **Not sent:** the patient's name, birth year and the facility's name. Other identifying details typed into notes are sent as typed.
- **On a phone:** records are in an encrypted database whose key is in the device keychain or keystore. There is no backup or sync, so uninstalling the app, losing the phone or moving to a new one loses the records.
- **In a browser:** records are not encrypted. Use the web version for testing only.

## Run it

```bash
npm install
npm run web        # opens in the browser
npm run android    # needs the Android SDK
npm run ios        # needs a Mac with Xcode
```

Expo Go lacks the encrypted database, so use one of the builds below for real records.

On Windows, `npm run android` can fail with a `ninja: error` because file paths get too long. If it does, [install CMake 3.31.6 and set `android.cmakeVersion`](https://docs.expo.dev/troubleshooting/windows-long-paths/).

### Installable builds

```bash
npx eas-cli@latest build --profile preview --platform android   # APK
npx eas-cli@latest build --profile simulator --platform ios     # for a Mac's iOS Simulator, no Apple account needed
npx eas-cli@latest build --profile preview --platform ios       # for iPhones, needs an Apple Developer account
npx eas-cli@latest build --profile production --platform all    # for the stores
```

To send Claude traffic through a hospital gateway, set `EXPO_PUBLIC_CLAUDE_BASE_URL` when building.

## Check it

```bash
npm run typecheck && npm run lint && npm test
npx playwright install chromium   # once
npm run test:e2e                  # full routine in phone and desktop browsers, with Claude and PubMed faked
```

`test:e2e` reuses an existing server on port 8099. Stop that server after changing code.

Each push to `master` also runs the full routine on an iPhone simulator, with Claude faked and the real PubMed: see `.github/workflows/ios-simulator.yml` and `tests/ios`. To try a change first, push it to a branch named `ios/…`.

## Code map

- `src/core`: the medical logic, with no UI: prompts, answer formats, evidence checks, allergies, the Claude and copy-paste engines.
- `src/case`, `src/patient`, `src/facility`, `src/ui`: components.
- `src/app`: screens (Expo Router).
- `src/storage`, `src/state`: records on the device, and requests in progress.

**Adding voice:** every text field is a `ClinicalInput`. Implement `DictationProvider` in `src/input/dictation.ts` and pass it to `setDictationProvider`; the fields then offer dictation.
