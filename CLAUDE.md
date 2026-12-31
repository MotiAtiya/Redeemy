# Redeemy — Claude Instructions

## App Overview

Redeemy is a Hebrew-first (RTL) iOS/Android app for managing personal financial records. It has **5 core features**, each with its own Firestore collection, Zustand store, onSnapshot listener, full CRUD screens, local notifications, multi-image support, and family sharing.

| Feature | Hebrew | Tab | Add Screen | Detail Screen |
|---------|--------|-----|-----------|---------------|
| Credits (store vouchers / gift cards) | זיכויים | `(tabs)/credits.tsx` | `add-credit.tsx` | `credit/[id].tsx` |
| Warranties | אחריויות | `(tabs)/vault.tsx` (`vault/WarrantiesList`) | `add-warranty.tsx` | `warranty/[id].tsx` |
| Subscriptions | מנויים | `(tabs)/subscriptions.tsx` | `add-subscription.tsx` | `subscription/[id].tsx` |
| Occasions (birthdays, anniversaries, yahrzeit) | אירועים | `(tabs)/occasions.tsx` | `add-occasion.tsx` | `occasion/[id].tsx` |
| Documents (identity, car, home, money, insurance, health, work — see below) | מסמכים | `(tabs)/vault.tsx` (`vault/DocumentsList`) | `add-document.tsx` | `document/[id].tsx` |

Tabs: Home · Credits · Subscriptions · Occasions · Vault. Additional screens: `history.tsx` (redeemed/expired credits), `settings.tsx` (the gear on the home screen: settings, family, account, vault lock, data), `privacy.tsx` (how the data is protected, export: in the browser a ZIP of every photo and PDF plus the table, `planExportArchive` + `exportArchive.web.ts`; phones save the table only), `stores.tsx` (derived credit view), `notification-settings.tsx`, `onboarding.tsx` (one welcome page, then quick add or the family code), `quick-add.tsx` (quick add for everyone, from the +; both below), `family/create|join|[id].tsx`, `occasion-lists/` + `invite/[code].tsx` (shared occasion lists, below), `account.tsx`.

### Home screen

`(tabs)/index.tsx` shows what is coming up from all five lists. `lib/homeTimeline.ts` (pure, tested) collects the dates: credit/warranty/document expiry (an expired document stays 30 days), occasions, and for subscriptions only what `getNextReminderInfo` returns (trial or discount end, annual renewal, commitment end) — never a monthly billing day. Sections: this week, up to 31 days, a few up to 120 days. A 7-day strip on top; a row with more than "open" (a link, renewal on gov.il, "something broke") expands to show its actions. `lib/savings.ts`: credits redeemed this year + charges skipped this year after a subscription was cancelled or not renewed, per currency. The + opens `AddSheet` (the five forms, and quick add). A document whose reminder is within 120 days shows even when its expiry is further (`remindOn`: a passport, half a year ahead) and stays from that reminder on (`isDue`). One suggestion at a time: `ReminderBanner` while reminders don't reach this device (phones too), then `pickHomeNudge` (`lib/homeNudge.ts`, pure, tested): a missing date, then a photo of an identity paper added in the last 30 days, only the user's own items; then a kind not used yet. "Not now" is kept per device in `settingsStore.dismissedSuggestions`.

### Quick add (`components/redeemy/quickAdd/`)

`QuickAdd` = tick (`QuickPick`) → a question or two about each (`QuickFill`) → what was saved, with the first reminder as a ticket, and the question about notifications (`QuickDone`). `firstTime` changes the words and skips "whose is it?"; someone who uses the app sees what they already have. The items and what each must have are in `lib/quickStart.ts` (pure, tested).

- Nothing is saved with a made-up answer. A document or a credit without its date is saved with `dateMissing: true` (a document also `noExpiry`, for older versions): badge "חסר תאריך", no reminder, and `MissingDateSheet` asks from the last step, home and the item's screen. A subscription without a price, or a birthday without a name or a date, is not saved, and the last step says so.
- The billing day is not asked: `billingDayOfMonth` stays empty, `getNextChargeDate` is then null, and the subscription's screen asks once (`BillingDayQuestion`). Never fall back to a day.
- A second try saves only what failed. Someone new counts as onboarded as soon as something is saved.
- Screens that say when a reminder comes ask `upcomingReminders` (`lib/reminders/upcoming.ts`), which reads `computeReminders`.
- `useReminderPermission` is the one hook for turning reminders on, on phones and in browsers (`on` / `ask` / `install` / `blocked`). While `ReminderAsk` is up, `leavePermissionToScreen` holds back the phone's own question.

### Joining a family

`components/redeemy/family/JoinFamily` is both the route and a step of the onboarding. `readInviteCode` takes the code out of the whole pasted invitation (`family.manageScreen.inviteMessage`; a test pastes it). Then `JoinedFamily`: whose family, who is in it, and the nearest reminder.

### Vault

Warranties and documents share the Vault tab, with a two-way switch (`?show=documents|warranties`). The optional lock (`settingsStore.vaultLock`, `vaultLock.web.ts`) is a WebAuthn platform passkey — browser only for now; phones say unsupported until `expo-local-authentication` is in a store build. `VaultGate` wraps the tab, both detail screens and (`once`) the edit form of a document; the vault locks when the app goes to the background or another tab opens. It is a screen lock, not encryption. Signing out clears it.

### Wide browser windows

`lib/layout.ts` (pure, tested) picks `phone` (< 768px, and always in the phone app), `tablet` or `desktop` (≥ 1100px); `useLayoutSize` / `useIsWide` read it. On tablet and desktop `AppFrame.web.tsx` puts `AppSidebar` beside the screens (a rail of icons on a tablet) and the tab bar is hidden: warranties and documents are two entries there (`/vault?show=…`, no `VaultSwitch`). On a desktop, home is two columns (`MonthCalendar` + savings beside the timeline), and the lists and items use `MasterDetail`: the tab draws its list with an empty pane, and `DetailScreen` draws the list beside the item, so an item keeps its own address. The list lives in a component per feature (`components/redeemy/lists/`, `vault/`) and opens items through `useListPane().open` (another item replaces the open one). Search, sort and chips are kept in `listViewStore` so every copy of a list agrees. On any wide window the forms (`StepFormScreen`, `transparentModal` on web) and sheets (`SheetPanel`) are dialogs in the middle; Escape closes them; a form keeps the width of the screen under it (`isFormPath`). Other screens stay a 720px column (`COLUMN_MAX_WIDTH`). List search, sort, chips and scroll positions are forgotten on sign-out (`resetListViews`).

The keyboard and mouse on a wide window: ⌘K / Ctrl+K (or the sidebar's "חיפוש") opens `SearchDialog`, one search over the five lists, history included, warranties and documents left out while the vault is locked (`lib/globalSearch.ts`, pure, tested). In a form, Enter does what the main button does (not in a multi-line field or on a focused button). `StepFormScreen` listens in the capture phase, because react-native-web's `TextInput` stops key events, and decides after the event: a field's `onSubmitEditing` or a `SheetPanel` cancels it (`preventDefault`), and another `aria-modal` window over the form takes the keys. Photos and PDFs can be dragged onto the photo step or pasted (`useFileDrop`; photos go through the crop like picked ones). With a mouse (`useCanHover`), home rows open the item and show their other actions while the pointer is over them.

### Day-only dates

Stored at 12:00 local (`atNoon`, applied by `stripUndefined`/`buildUpdatePayload` to `DAY_FIELDS` in `firestoreUtils.ts`), so a time-zone shift never moves the day. Moments (`redeemedAt`, `cancelledAt`…) are stored as they are.

---

## Tech Stack

- **React Native + Expo Router v3** (file-based routing under `src/app/`)
- **Firebase**: Firestore (optimistic updates + onSnapshot), Auth, Storage
- **Zustand v5** stores: `authStore`, `creditsStore`, `warrantiesStore`, `subscriptionsStore`, `occasionsStore`, `documentsStore`, `familyStore`, `settingsStore` (persisted via AsyncStorage), `uiStore`
- **Reminders** — decided in one pure function, `src/lib/reminders/computeReminders.ts`; delivered by `expo-notifications` on phones (`deliverReminders.ts`) and by web push in the browser (`server/`)
- **Browser version** — the same app through react-native-web. Platform differences live in `.web.ts(x)` files next to the native file, never in copies of a screen
- **react-i18next** — `he.json` + `en.json` under `src/locales/`
- **TypeScript strict mode**
- **Colors**: always via `useAppTheme()` hook (supports dark mode). Never hardcode colors. The device scheme comes from `useSystemScheme` (in the browser react-native-web's `useColorScheme` misses switches); `AppFrame.web.tsx` carries the theme to the page: since iOS 26 the bars behind the clock and at the bottom ignore `theme-color` and sample the page, only on load or when a fixed element comes or goes, so a theme change inserts a fixed strip for two frames (`resampleBarColors`).
- All async data operations live in `src/lib/` (e.g. `firestoreCredits.ts`, `firestoreSubscriptions.ts`). Screens never import Firebase SDK directly.

---

## Universal Patterns (apply to all 5 features)

- **Amounts** stored as integer **agorot** (× 100). `formatCurrency(agorot)` for display only. Never store decimals.
- **Images**: up to 3 per item. Stored as `images: string[]` (download URLs) + `thumbnails: string[]`. Old single-image fields (`imageUrl`, `thumbnailUrl`) kept for credit backward compat.
- **Family sharing**: every item has optional `familyId`, `createdBy` (userId), `createdByName`. When user is in a family, all queries switch from `userId ==` to `familyId ==`.
- **Optimistic UI**: Zustand store updated immediately, Firestore write in background.
- **Multi-step forms**: `useStepForm` (steps, back/next, exit warning when something changed) + `StepFormScreen` (back from the second step, an X on every step; an answer that adds or removes steps grows or shrinks the dots). In the browser a box around something that slides is `overflow: 'clip'`, never `hidden`: the browser scrolls a hidden box to show a field focused while it is off to the side (`autoFocus` on a step sliding in), shifting the whole screen. The last step is always a `SummaryStep` whose rows open their step and come back. Adding walks the steps; editing opens on the summary. Save through `useItemSave` → `saveItem` (store first, server after, rolled back on failure; cleared optional fields are `undefined`). Shared steps: `FormStep`, `FormField`, `AmountInput`, `ExpiryField` (with `expiryAnswer`: no date is pre-filled), `PhotoPickerStep` (photos are optional), `CategoryRow`, `NotesField`.
- **Detail screens**: `DetailScreen` frame (header, `HeroCard`, `DetailCard`/`DetailRow`, `DetailFooter`), actions through `useItemAction` and `confirmDelete` (`lib/itemDialogs.ts`). Lists: `ListScreen` with `SortMenu` and `FilterChips`; cards on `ItemCard`/`StatusBadge` with tones from `lib/urgency.ts`.
- **Load errors**: a listener that fails sets `syncStore.failed`; `ListScreen` (and home) show `LoadError` with a retry (`syncStore.retry` re-subscribes).
- **Brand** (`components/redeemy/brand/`, from the brand kit): `Illustration` for a list that is empty because nothing was added yet (`EmptyState illustration=`; other messages keep an icon), `TicketLoader` instead of `ActivityIndicator` (`size="small"` in buttons; shows nothing for the first 0.3 s), `ListSkeleton` while a list loads, `RedeemAnimation` (the stub tears off) when a credit is marked as fully used. The logo inside the app (sign-in, the onboarding welcome, settings' about card) is `LogoTicket` (the bare ticket, no tile; pass `holeColor` on a card) with `Wordmark` (the name in Rubik Bold as a drawing, `wordmark.ts`; no font is loaded). Drawing colours are `brand*` in the theme. The browser's opening screen is `#splash` in `public/index.html` (the ticket without its ✓, always in the brand teal: with a dark startup image too, iOS showed it to light phones; while it is up `<html>` has `splashing` (the page behind it in the same gradient: Safari paints the page's background a moment before the opening screen) and, in the home-screen app, `splash-fit` (its height under the status bar, from `build:icons`' table, since iOS gives the page a wrong height for the first frames)); its ✓ is drawn by CSS as soon as the page shows; `hideSplash()` (`lib/splash.web.ts`, called by the auth gate) fades it as soon as the app is ready (a ✓ still being drawn, at most 0.35 s, is let finish; never a fixed minimum); the iPhone startup images in `public/splash/` are rendered from the same markup by `build:icons`.
- **Shared UI**: `PrimaryButton`, `IconButton` (always a label), `ScreenHeader`, `BottomSheet`/`ChoiceSheet`, `SettingsList`, `EmptyState`. On the web `hitSlop` does nothing, so touch targets are real 44px.
- **Reminders**: screens never schedule or cancel anything. `useReminderSync()` (root) recomputes all reminders whenever items or settings change and reconciles the device's schedule with them. Everyone in the family gets reminders for all the family's items, each by their own settings. No notification ids are stored on items (old `notificationIds` fields are ignored). **Shabbat and festivals** (`shabbatMode`, "בלי התראות בשבת ובחג"; times in `lib/reminders/restDays.ts`: Israel's festivals, Jerusalem's sunset as clock times on the device's day, candles 40 min before, Shabbat out 72 min after sunset by Rabbeinu Tam, the latest custom): a reminder that would come between candle lighting and Havdalah moves before it (the user's hour on the eve, or an hour before candle lighting): a deadline, a "still worth it?" review (it falls on a renewal day) and an occasion's own day alike. Only a month's club benefits wait for Havdalah (the day before is another month); its words follow the day it is really sent, and one moved onto the day of another reminder about the same thing is dropped.
- **Photo viewing**: detail screens show photos through `ItemPhotos` → `ImageCarousel` (big photo + thumbnails) → `PhotoViewer` (full screen in the app's own header and colours, with a caption card whose code has a copy button; pass `photoCaption` to `DetailScreen`). Gestures live in `PhotoStage` (`.web.tsx` uses pointer events and CSS transforms; native uses gesture-handler); the geometry (fit, pinch around a point, swipe target, RTL order) is pure code in `lib/zoom.ts` with tests.
- **Images and items**: create the item before uploading its images, and delete the images before the item — the Storage rules look the item up.
- **Edits** never send `userId`, `familyId` or `createdBy*` — the rules refuse an ownership change.
- **Links**: web addresses in notes open when tapped (`NotesRow` → `LinkedText`, `splitLinks` in `lib/links.ts`). Credits, subscriptions, warranties and documents also have an optional `link` (voucher page / where to manage the subscription / digital receipt / the document online), asked with `LinkField` and shown with `LinkRow` (site name, copy, open). Store only what `normalizeLink` returns: http(s) only, `https://` added when missing. Links open through `openLink` (system browser, or a new tab on the web).
- **Status enums**: each feature has its own `*Status` enum. Never use raw strings.
- **Time until a date**: always through `lib/timeLeft.ts` (pure, tested): `formatTimeUntil` ("מחר", "בעוד שבועיים", "בעוד כמעט שנתיים") and `formatTimeRemaining` ("נותרו 10 ימים", "נותרה שנה וחצי"). Days under 14, weeks under 2 months, then months and years with "כמעט" / "יותר מ-" / "וחצי"; never more time than is left. Badges, home, cards and reminder texts all use it: no string counts days by itself.

---

## Subscription Data Model — Key Concepts

The form asks for the **dates that matter** (next charge, until when the current price holds, until when the user is bound). It never derives them from a signup date plus durations. Three questions define a subscription; `src/lib/subscriptionForm.ts` maps the answers to the stored fields and back:

| Question | Answer | Stored as |
|---|---|---|
| How do you pay? | monthly | `billingCycle: MONTHLY`, `billingDayOfMonth` (1–31, clamped to short months; display only) |
| | annual | `billingCycle: ANNUAL`, `nextBillingDate` = end of the paid year |
| | free | `isFree: true` |
| Price now? (paid only) | regular | `amountAgorot` |
| | trial | `isFreeTrial`, `specialPeriodType: 'trial'`, `trialEndsDate` = first charge, `priceAfterTrialAgorot`, `amountAgorot: 0`. The first paid year starts when the trial ends |
| | discount | `specialPeriodType: 'discounted'`, `trialEndsDate`, `specialPeriodPriceAgorot` = price **per charge** (per month / per year) |
| Until when? | open | monthly: `hasFixedPeriod: false`; annual: `renewalType: 'auto'` |
| | commitment (monthly) | `hasFixedPeriod: true`, `commitmentEndDate`, `renewalType: 'auto'`. After that date it becomes month to month |
| | ends (manual) | `renewalType: 'manual'`, `commitmentEndDate` (monthly) or `nextBillingDate` (annual). On that date the app asks "did you renew?" |

Older records may also hold `registrationDate`, `specialPeriodUnit/Months/Days`, `freeTrialMonths`, `commitmentMonths`. They are still read where needed (`commitmentMonths` = length of a renewed term, 12 if missing). Keep writing the shared fields: family members may use an older phone app.

`subscriptionUtils.ts` has the date and price logic. `getDueUpdate()` returns everything that time alone changes (trial ended, commitment ended, new annual term) and is applied by the listener.

### Subscription Reminders

All of it is in `computeReminders.ts`:

| Type | Reminder |
|------|---------------------|
| Free, and month to month | "Still worth it?" every `freeReviewReminderMonths` months (default 6) |
| Monthly with `commitmentEndDate` | N days before **`commitmentEndDate`** |
| Annual | N days before **`nextBillingDate`** |

N = `subscriptionReminderDays` from settings (default: 3). A second reminder comes 1 day before if `subscriptionLastDayAlert` is on (always for manual renewal). A club's reminders speak of its membership (`reminders.club.*`).

**Trial / discount**: a week before `trialEndsDate`; when the whole period is under 28 days, `min(floor(days/2), 3)` days before, at least 1. A trial also gets one the day before paying starts.

**Critical rule:** a monthly subscription must NEVER remind before individual billing days. `billingDayOfMonth` never drives a reminder.

The detail screen says when the next "still worth it?" comes, through `nextReviewReminder` (`lib/reminders/nextReview.ts`), which asks `computeReminders` itself.

"No review" is `noReviewReminder: true` (never `freeReviewReminderMonths: 0`: the code takes at least 1, so that would remind every month).

### Customer clubs (מועדוני לקוחות)

A club is a subscription in the `loyalty` category that is free or paid until a date (`isClub` in `lib/clubs.ts`, pure, tested): older free ones in that category open as clubs too. The form's first question is subscription or club (`kind`); a club asks the store (`StoreAutocomplete`), the fee (free / until a date, stored as annual), what happens at its end, and a benefit month: `perkType` (`birthday` | `anniversary`) + `perkMonth` (1–12, calendar month only, suggested from the latest club with the same benefit). New clubs default to no periodic review. `computeReminders` sends one reminder on the 1st of each benefit month for all its clubs (`club-perks:{month}`); home shows each club during its month, until the month's last day; a credit's screen says when the user has a club at that store (`findClubForStore`: same name, or one is the first words of the other).

---

## Occasions — Key Concepts

Occasions support both **Gregorian and Hebrew calendar** dates. Key fields:

```
type: 'birthday' | 'anniversary' | 'yahrzeit' | 'other'
date: Date                   → Gregorian date
useHebrewDate: boolean        → if true, anniversary fires on Hebrew calendar date each year
hebrewDay / hebrewMonth       → stored Hebrew date components
adarCustom                    → 'first' | 'second' | 'both' (default): which Adar in a leap year, only for a yahrzeit from a regular-year Adar
label: string                 → custom name (for 'other' type)
```

The form asks two separate things (`src/lib/occasionForm.ts`, pure, tested): the calendar the date is **typed** in (`HebrewDatePicker` / `hebrewDateInput.ts`, or the Gregorian picker), and, in its own step, the calendar it is **marked** by every year (`useHebrewDate`; default: a yahrzeit by the Hebrew date, anything else by the calendar it was typed in). The cards show the real yearly date of each. "Was it in the evening?" is asked only when the two differ, because only then is the date carried across and a Hebrew day starts at sunset: `eventDate` is always the real Gregorian day and `afterSunset` whether it was in the evening. The typing calendar is not stored: an edit opens in the marking calendar, or in the other one when `afterSunset` is set (`occasionDateAnswers`), so saving again changes nothing. The detail screen says which calendar it is marked by and when the reminders come (`occasionReminderTimes`, the same rules as `computeReminders`). An occasion kept by the Hebrew date is reminded of when its Hebrew day begins: at sunset the evening before, once, and not again in the morning (a yahrzeit like any other; only its words differ: a memorial candle, or wishes for a birthday/anniversary). With `shabbatMode` a day that begins as Shabbat goes out is reminded of after Havdalah, and one that begins as it comes in an hour before candle lighting. A yahrzeit does that whatever the setting: its words say to light a memorial candle, which must never come on Shabbat or a festival. The form's marking step says so under the Hebrew option (`addOccasion.reminderNote`).

Hebrew date logic is in `src/lib/hebrewDate.ts`. Always pass the whole occasion (`getNextOccasionDate(occasion)` etc.): the Adar rules depend on the type and the original year.

---

## Shared Occasion Lists (רשימות)

The household family shares everything; a **list** shares only occasions, with anyone (the extended family, friends). A user can be in many lists and in a family at once.

- `occasionLists/{id}`: `name`, `color` (key of `LIST_COLORS`), `adminId`, `members{uid: {displayName, photoURL?, joinedAt, reminders?, inviteCode?}}`, `memberIds` (mirror of the keys, for the `array-contains` query; the rules check they match), `removedIds` (taken out by the admin: the rules refuse their joining again). Up to 50 members. Entries are written by other people's devices: the rules check each one's shape, and the client never trusts it.
- An occasion in a list has `listId` and never `familyId` (the rules refuse both). Every member reads and edits it; only its owner moves it in or out (the form's "לאיזו רשימה?" step, or picking occasions when creating a list); its owner or the list admin deletes it. It stays in the list when its owner leaves; the last one out deletes the list and its occasions. A leaving admin hands over to the longest-standing member.
- `occasionsStore` merges sources: `'own'` (the user/family listener, which drops `listId` docs) and `list:{id}` (one listener per list, `useOccasionListsListener`). Family migration and "delete my data" skip list occasions.
- Invites: `/invites/{code}` with `listId`, `listName`, `inviterName`, `counts` — readable **without signing in**, so `invite/[code].tsx` shows who invites to what. Any member makes one (a week; a new one when under 2 days are left, and the old one keeps working until it expires). The list screen makes it only after the list's occasions arrived (the invite counts them). Joining writes your own entry with the invite code; the rules check the invite. The link is `redeemy.vercel.app/invite/CODE`; a signed-out visitor is kept in `uiStore.pendingInvite` through sign-in, and somebody new goes on to onboarding after joining.
- Reminders: each member picks for themselves per list — `all` (their usual settings), `day` (only on the day), `none` — passed to `computeReminders` as `occasionListLevels` (also by `server/sendReminders.ts`).
- Loading: `occasionListsStore.answered` marks the lists whose occasions the server sent; `useReminderSync` waits for `listsSettled`, so reminders are never cancelled for occasions that have not arrived. A failed listener keeps what it had and sets `syncStore.failed.occasions`.
- After joining, `occasion-lists/[id]?joined=1` offers to delete one's own copies of the same occasions (`findDuplicates`: same type, same day, a word of the name in common or a relative word; never household items). Nothing is deleted unless chosen. The form warns when a name in a list only makes sense to its writer ("אמא", `relativeWordIn`).
- Screens: `occasion-lists/index|create|[id].tsx`, `invite/[code].tsx`; the Occasions tab gets a row of chips per list over a row per type (both apply together; `ListScreen`'s `secondFilter`) and a people button that opens the chosen list, or all lists when none is chosen. Pure logic in `lib/occasionLists.ts` (tested); Firestore in `lib/firestoreOccasionLists.ts`.

## Documents — Key Concepts

A document vault, not only things that expire. `src/constants/documentTypes.ts` is the catalog: 33 types in 8 categories (identity, vehicle, home, finance, insurance, health, career, other). Each type says whether expiry is asked (`expiry: 'ask' | 'none'`; `none` stores `noExpiry: true`), what the name is (`owner`: person / vehicle / property), whether it has its own date (`date`: contract `start` or `issued`, stored as `documentDate`), an optional `earlyReminderDays` (passport 180, rental contract 90) that `computeReminders` adds as `document:{id}:early`, and an optional `renewalUrl` (the gov.il page where it is renewed: ID card, passport, driving and vehicle licence), shown on the detail screen.

- The form asks category → type (skipped when the category has one) → name → date → expiry → photos and PDFs → summary. From the summary, the type row goes through the category and on to the type (`useStepForm.continueTo`).
- Insurance types (`insurer: true` in the catalog, car insurance included) also ask, optionally, for the company: `insurer`, suggested from `data/insurers.ts`. It shows beside the owner on the card (`getDocumentSubtitle`), and the search finds it.
- The list filters by category. `license` is the old "licence of any kind": kept for stored items, offered only to an item that has it. A type the app doesn't know reads as "other" (`documentTypeInfo`, `getDocumentTypeLabel`).
- New type → add it to the catalog and to `documents.types` + `addDocument.typeDetail.placeholder` in both locales (a test checks), and to `documentTypes` in the admin app's messages.

**PDFs (documents only):** `files: DocumentFile[]` (url, name, size, pages, thumbnailUrl, encrypted), up to 3, 10 MB each, at `documents/{id}/{uuid}.pdf` with `{uuid}_pdfthumb.jpg`. Picked in the browser only for now (`pickPdf.web.ts`); `pdfPreview.web.ts` loads pdf.js on first use to count pages and draw page 1, and recognises password-locked files. Phones show and open PDFs (`openFile.ts`, in-app browser) but can't pick one yet: that needs `expo-document-picker`, so a new store build. Saved through `saveItem`'s `files` option; deleting the item deletes the whole folder.

**Naming a PDF:** a PDF keeps its picked name, and the pencil on its row in the form changes it (`RenamePdfField`, `lib/pdfName.ts`, always ends in `.pdf`), before the upload or in a later edit. Renaming a stored one changes `files[].name` and the download name in Storage (`updateStoredNames`); nothing is uploaded again. Photos have no name: a shared photo is named after its item.

**Unlocking a PDF:** for a locked file the form offers a password field (`UnlockPdfField`). `pdfUnlock.web.ts` first checks the password with pdf.js (`opensWithPassword`), then runs qpdf compiled to WebAssembly (`@neslinesli93/qpdf-wasm`, `--decrypt`) on the device and saves the result as an open file. The password is never stored or sent. Without a password the file is saved locked. The WASM file is served from `public/vendor/qpdf-{version}.wasm`: after upgrading the package, copy `node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm` there under the new version (a test checks the copy matches).

## Browser Version and Push

- `npm run build:web` (`scripts/build-vercel.mjs`) builds the site and the daily job into `.vercel/output`.
- `server/sendReminders.ts` runs every quarter of an hour from 6:00 to 23:59 Israel time and hourly at night (Vercel Schedules, beta, free on Hobby: 5,000 runs a month, these are about 2,400; declared in `build-vercel.mjs`, which replaced the daily cron), reuses `computeReminders` in Israel time, and sends through `web-push` to the browsers in `pushSubscriptions` what came due since `sentUntil` (never more than 12 hours late; a `notOnShabbat` reminder that a late run reaches during Shabbat is left out). It loads a person's items only when a browser's `nextAt` has come, or once a day; the browser writes `nextAt` whenever its reminders change (`deliverReminders.web.ts` → `setNextReminder`), so something added today is sent on time. The message has two forms (`pushPayload`): a declarative one, which an iPhone (iOS 18.4+) shows and opens at its full address (`navigate`) by itself, because iOS does not always tell the service worker about a tap; and the fields `public/sw.js` shows and opens in other browsers. `sw.js` caches nothing.
- The site is https://redeemy.vercel.app (Vercel project `redeemy`). Every push to its production branch, `web-version`, deploys it. After merging to `main`, change the production branch in Vercel.
- On iPhone, push works only after the site was added to the home screen. The browser has the hour setting too; a run lands somewhere in its quarter, so a reminder may come up to about 15 minutes late.
- Storage CORS: the browser reads photo bytes (share, download, ZIP export) only because the bucket allows the site: `firebase/storage-cors.json`, applied with `gcloud storage buckets update gs://redeemy-39e9b.firebasestorage.app --cors-file=firebase/storage-cors.json`. A new domain must be added there.
- Server settings: `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY`, `CRON_SECRET`, `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` (the site's own URL).

## Checks

- `npm run typecheck`, `npm run test:ci`
- Trying the app without touching real data: `firebase emulators:start --only auth,firestore,storage --project redeemy-39e9b`, then `FIREBASE_EMULATOR_HOST=localhost npx expo start --web`, then `node scripts/seed-emulator.mjs [--items]` (test account and sample items; the sign-in is in the script).
- App icon: one drawing (the tilted ticket with a ✓) in `scripts/build-icons.mjs`. `npm run build:icons` writes `assets/brand/*.svg` and every PNG (iPhone, Android adaptive + notification, splash, in-app logos, favicon, web manifest, the link-preview images `public/og.png` and `og-invite.png`; `build-vercel.mjs` serves `/invite/*` an `invite.html` with the invite preview) with headless Chrome. Never edit the PNGs by hand.
- `npm run test:rules` — security rules on the local emulator. Run it after every change in `firebase/*.rules`, and deploy rules before the app that needs them.

---

## RTL / Hebrew Layout Rules

The app runs in Hebrew (RTL) mode via `I18nManager.forceRTL(true)`. When `I18nManager.isRTL === true`, React Native's Yoga layout engine automatically mirrors flex layouts — `flexDirection: 'row'` flows right-to-left, and `flex-start` on the cross axis of a column container is the **right** side.

### Rule 1 — Free-standing text (labels, card titles, descriptions)

Use `alignSelf: 'flex-start'`. In RTL, `flex-start` = right. The text element positions itself at the right edge with its natural width, and multi-line text wraps within the parent container.

```javascript
choiceCardTitle: { alignSelf: 'flex-start' },
choiceCardDesc:  { alignSelf: 'flex-start' },
subLabel:        { alignSelf: 'flex-start' },
amountError:     { alignSelf: 'flex-start' },
```

**Do NOT use `textAlign: 'right'` for these** — if the Text element doesn't fill its parent's width (which is the default for free-standing text), `textAlign` has no visible effect.

### Rule 2 — Text inside a `flex: 1` or stretched container

Use `textAlign: isRTL ? 'right' : 'left'`. These elements already fill their allocated space (via `flex: 1` or `alignSelf: 'stretch'`), so you need to align the text content within that space.

```javascript
dateButtonText:  { flex: 1, textAlign: isRTL ? 'right' : 'left' },
reminderNoteText:{ textAlign: isRTL ? 'right' : 'left' },
summaryLabel:    { width: 90, textAlign: isRTL ? 'right' : 'left' },
```

### Rule 5 — Toggle row labels (label + Switch side by side)

**Do NOT put `flex: 1` directly on the `<Text>` label.** Even with `textAlign: 'right'`, a `flex: 1` Text in an RTL row does not reliably right-align its content. Instead, wrap the label in a `<View style={{ flex: 1 }}>` and use `alignSelf: 'flex-start'` on the Text itself (Rule 1). This is the proven pattern used in `notification-settings.tsx`.

```jsx
// ✅ Correct
<View style={styles.toggleRow}>
  <View style={{ flex: 1 }}>
    <Text style={{ fontSize: 15, color: colors.textPrimary, alignSelf: 'flex-start' }}>
      {label}
    </Text>
  </View>
  <Switch ... />
</View>

// ❌ Wrong — text appears left-aligned in RTL despite textAlign: 'right'
<View style={styles.toggleRow}>
  <Text style={{ flex: 1, textAlign: 'right' }}>{label}</Text>
  <Switch ... />
</View>
```

### Rule 3 — Row direction for icon+text pairs

Use `flexDirection: isRTL ? 'row-reverse' : 'row'` so that icon and text swap sides correctly (icon stays visually at the start of the text in RTL).

```javascript
dateButton: { flexDirection: isRTL ? 'row-reverse' : 'row' },
summaryRow: { flexDirection: isRTL ? 'row-reverse' : 'row' },
```

### Rule 4 — Already-working patterns (do not change)

- `flexDirection: 'row'` without conditional — automatically RTL when `I18nManager.isRTL = true` (no override needed unless a parent has `direction: 'ltr'`).
- `textAlign: 'center'` — direction-neutral, always fine.

### Rule 6 — Multi-line text alignment in RTL

React Native with `I18nManager.forceRTL(true)` treats `textAlign` **logically** (not physically):
- `textAlign: 'left'` in RTL → visual **RIGHT** ✓ (logical start in RTL)
- `textAlign: 'right'` in RTL → visual **LEFT** ❌ (logical end in RTL)

This is counterintuitive but confirmed by testing.

**Single-line free-standing text**: use `alignSelf: 'flex-start'` (Rule 1). No `textAlign` needed — the element is positioned at the right edge with its natural width.

**Multi-line wrapping text** (title/subtitle that wraps to 2+ lines): the element fills its container width, so `alignSelf` alone is not enough. Use `textAlign: 'left'` to get visual-right alignment in RTL.

```jsx
// shared style for step titles (works for single-line)
stepTitle: { fontSize: 26, fontWeight: '700', alignSelf: 'flex-start' },

// override for a specific title that wraps to 2 lines
<Text style={[styles.stepTitle, { textAlign: 'left' }]}>…</Text>

// for stepSub that wraps:
<Text style={[styles.stepSub, { textAlign: 'left' }]}>…</Text>
```

**Never use `textAlign: 'right'`** for right-alignment in this RTL app — it produces visual-left.

### Canonical RTL pattern

`subscription/[id].tsx` uses `alignSelf: 'flex-start'` on `detailLabel` and `detailValue` — this is the reference RTL pattern for the app.
