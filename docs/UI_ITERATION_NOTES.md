# UI / UX Iteration Notes

**Read this file first if you're picking up screen layout or look-and-feel
work in a new session.** This is the companion tracker to
`docs/APP_STORE_RELEASE_PROGRESS.md`. The two tracks are independent —
release-gate work does not block UI iteration and vice versa — but both get
tracked with the same discipline: nothing is "done" until it's verified, and
nothing stays undocumented between sessions.

This track has no fixed finish line the way the release-gate phases do.
Screens get revisited multiple times as real usage surfaces what doesn't
read right on an actual phone. Expect rounds, not a single final pass.

## Ground rules (apply to every item below)

- Every screen is high-mobile-usage. Always check narrow-width (phone)
  rendering, not just desktop-width — a fix that looks right on a wide
  browser window is not verified until it's checked at phone width.
- Bolt mockups are the design source of truth where one exists for a
  screen. If a request conflicts with an existing Bolt reference, flag
  that explicitly rather than silently deviating.
- Every fix gets the same verification discipline as code fixes:
  `npx tsc --noEmit` and a real `expo export --platform web` build, plus
  a visual check (screenshot or description of what changed) — not just
  "should look fine now."
- Update the status table and Session Log below every time an item moves,
  even partially. This file is the source of truth for what's actually
  true right now, more than any conversation history.
- When closing an item, note *why* it was broken, not just that it's
  fixed — the same root cause (e.g. a component sized for one context
  reused in another) tends to recur in new screens.

## Status legend

- 🔴 Open — not yet addressed
- 🟡 In progress — partially fixed or fix unverified on a real device
- 🟢 Resolved — fixed and verified (typecheck/build + visual check)

## Known issues

| # | Screen / area | Issue | Status | Notes |
|---|---|---|---|---|
| 1 | Our Story page (`StoryCarCard.tsx` → `CollectionPhotoGallery.tsx`) | Car photo cropped, didn't render bumper-to-bumper/top-to-bottom | 🟢 Resolved | `resizeMode` changed `cover` → `contain` |
| 2 | Family Tree page — per-member thumbnails (`MemberTile.tsx`) | Same cropping issue as #1 | 🟢 Resolved | Same `resizeMode` fix applied |
| 3 | Family Tree page — Collection section placards | Car image rendered blank (no image at all), while per-member thumbnails above worked fine | 🟢 Resolved | Root cause: `CarCard` (built for the Member Edit single-card carousel, fixed-width ~82% of screen) was reused in a scrollable list context it wasn't designed for. Fixed by building a purpose-made `CollectionCarRow.tsx` instead of forcing `CarCard` into a second context. |
| 4 | General | Screens were originally designed to match Bolt reference mockups 1:1; several have since drifted through iterative fixes (navigation restructuring, tab renames, merges) and may need a fresh side-by-side pass against the original Bolt references | 🔴 Open | Not yet scoped into specific screens — flag during next design pass |
| 5 | General | No systematic phone-width visual regression check exists yet (verification so far has been typecheck/build + manual description, not an actual rendered screenshot at mobile width) | 🟡 In progress | Blocked on live Supabase credentials in the dev sandbox — see Session Log 2026-10-04. Code-level audit substituted this round; a real rendered screenshot still needs Malcolm's own environment or shared credentials. |
| 6 | Member Edit carousel (`CarCard.tsx`) | Two compounding bugs: (1) `CARD_WIDTH` was computed once at module load from `Dimensions.get('window').width`, so on web it never updated if the browser window was resized after first load; (2) the photo box was a fixed 90px tall inside a card ~82% of screen width (~307px on a typical phone) — a ~3.4:1 letterbox. `resizeMode="contain"` (already fixed from `cover`) stopped cropping, but left the car rendering tiny inside a wide, mostly-empty box. | 🟢 Resolved | Switched to `useWindowDimensions()` (reactive per render) and made the photo box a 4:3-of-card-width ratio instead of a fixed height. Verified: typecheck, lint (0 new issues), `expo export --platform web` all pass. Visual confirmation at real mobile width still pending — see #5. |
| 7 | Family Tree home (`MyTreeScreen.tsx`, `MemberTile.tsx`) | 250px logo banner and the full car list pushed family members off the first screen; member tiles laid out four fixed 63px thumbnails (270px) in a ~160px tile, spilling into the next column; custom scroll arrows | 🟡 In progress | Reworked 2026-11-16: small mark beside the family name, members first, three flexible thumbnails + "+N", arrows removed. Rendered at 390pt and 320pt from the real web build — real iPhone still pending. |
| 8 | Add Car (`AddCarScreen.tsx`) | Year/Make/Model three-across (~100px each); story hidden under "More details"; photo could not be replaced; two stacked title bars when opened from a member; errors shown via `Alert.alert` (invisible on web) | 🟡 In progress | Reworked 2026-11-16. Same verification as #7. |
| 9 | Our Story (`StoryCarCard.tsx`) | Photo gallery width was guessed from the window width and ignored the card's own padding, so photos overhung the card's right edge | 🟢 Superseded | Card measured itself (2026-11-16). 2026-11-29: `StoryCarCard.tsx` removed by v2 slice 4 (row 22) — the timeline cards use slice 2's `CarPicture` inside a fixed-ratio box, so there is no width guess left to get wrong. |
| 10 | Member car screen (`MemberEditScreen.tsx`, `CarCard.tsx`) | Prev/next arrows floated over the card; "Fun facts coming soon" placeholder on every card (App Review risk); long stories could be cut off | 🟡 In progress | One bottom bar (Reorder, "1 of N", Add); placeholder removed; each page scrolls. Keeps the 4:3 photo box from #6. Same verification as #7. |
| 11 | Brand | Logo's cartoon cars resembled Pixar's Cars characters | 🟢 Resolved | Replaced 2026-11-16 with an original mark (a road branching into a family tree); app icon, adaptive icon, splash and favicon added. |
| 12 | All inputs | Placeholder text too faint on a real iPhone (first Expo Go test) | 🟡 In progress | 2026-11-17: new `colors.placeholder` (#64748B, 4.8:1) on all 19 inputs. Root cause: onboarding used the iOS default grey; other screens used `colors.faint` (2.6:1). Needs Malcolm's eye on the phone. |
| 13 | Add / Edit car (`AddCarScreen.tsx`) | Malcolm, 2026-11-17 (Expo Go): Year and Make should be scroll lists; Trim should sit under Model with a list; Story should be below Fun fact; "How long was it in the family?" wrong for Currently driving; "See ones like it for sale" opened Google Shopping (parts) | 🟡 In progress | Done 2026-11-17 (decisions by Malcolm): slide-up list sheets (`PickerSheet.tsx`) for Year, Make (EPA brands for that year, 1984+; curated `classicMakes.ts` otherwise; "Not listed? Type it") and Trim (EPA engine/transmission options, typing fallback); Model now prefers EPA names so Trim can match; duration question follows status (hidden for Dream car); story after the extra details; Google "All" results. Rendered at 390/320 with faked Supabase+EPA responses. NOT checked: real EPA responses (sandbox has no network to it), whether EPA allows browser requests (web build falls back to typing if not), iPhone feel. |
| 14 | v2 navigation shell (`RootNavigator.tsx`, `AppTabBar.tsx`, `HeaderAvatar.tsx`, `tokens.ts`, `fonts.ts`) | v2 slice 1 (approved design 2026-11-28): tabs Tree · centre ＋ · Our Story; avatar → Settings in every header; warm paper + Nunito display font | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 | Built 2026-11-28 on `ui/v2-redesign`. ＋ opens Add Car as a modal pre-filled with the member on screen (yourself elsewhere); old "Add Car" tab removed; Settings and Add Car moved to the root stack; Tree tab's duplicate native header removed. Rendered at 390/320 from the real web build (Supabase faked). Needs Malcolm's Expo Go check. |
| 15 | Member car screen bottom bar (`MemberEditScreen.tsx`) | After slice 1 the screen showed TWO ＋ buttons (its own + the tab bar's), doing the same thing | 🟢 Resolved — verified on iPhone 2026-11-29 | Root cause: the bar was designed (2026-11-16) when no global ＋ existed. Removed the screen's ＋; bar only appears with 2+ cars. The 320pt squeeze it left is row 20. |
| 16 | Add Car (v2 slice 2: `AddCarScreen.tsx`, `useCarForm.ts`, `carForm/CarFormParts.tsx`) | Replace the one long Add form with the approved 4-step sheet: whose/status → Year/Make/Model/Trim → photo + colour → story. Pre-filled with the member on screen | 🟢 Resolved | Built 2026-11-28. Live preview card on every step; each Year/Make/Model/Trim row opens a list and auto-advances to the next EMPTY row; "Type it in" for older/unlisted cars; Next is blocked only on step 2 (year/make/model). Rendered at 390/320 next to `hf-add-car`. Verified on iPhone (Expo Go) 2026-11-29. |
| 17 | Edit Car (same files) | One scrolling form, same 4 groups (mockup `hf-edit-car`): photo hero, Whose & what, The car, The story, Remove this car | 🟢 Resolved | Built 2026-11-28. Edit pushes as a normal page ("‹ Back"); Add slides up as a sheet. Remove uses `ConfirmModal` (works on web). Verified on iPhone (Expo Go) 2026-11-29. |
| 18 | Navigation | Add/Edit car existed as 3 routes (root `AddCar` + `AddCarForMember` in each tab stack) | 🟢 Resolved | Root cause of ＋ vs. Edit behaving differently (modal vs. push, different titles). Now ONE root route `AddCar` `{member?, car?}`; presentation is chosen per call (`car` → card, else modal). typecheck/tests/web/iOS bundle pass. |
| 19 | Family Tree (v2 slice 3: `MyTreeScreen.tsx`, `FamilyTreeCanvas.tsx`, `utils/familyTreeLayout.ts`) | Replace the member card grid with the approved generations canvas (mockup `hf-tree`) + a Tree / Members switch | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 (round 2, commit e8929a6) | Built 2026-11-29. Root cause found: `parent_member_id` is never filled in by the app (Add member sends no reference name), so the layout also places people by relationship word (Mom/Dad up a row, Son/Daughter down, etc.) relative to the family's creator, and pairs you+spouse and Mom+Dad as couples — display only, nothing written. A real `parent_member_id` always wins; the canvas's "Add child" node writes one (existing column, no migration). Zoom: two-finger **pinch** (50–140%, keeps the spot between your fingers still) plus +/− buttons; drag to pan; opens at the zoom that fits (never under 80%) centred on you. Each person shows their first car **photos** (2 for one person, 3 for a couple, "+N" on the last; car icon in its colour when there is no photo). Members = the old grid + All cars. Round 2 after Malcolm's first iPhone look (2026-11-29). Needs Malcolm's Expo Go check of round 2. |
| 20 | Member car screen pager at 320pt (`MemberEditScreen.tsx`) | At 320×568 the bottom pager bar + tab bar cut the car card off above Edit/Delete | 🟢 Resolved — verified on iPhone 2026-11-29 | Root cause: the bar was its own ~69pt full-width row (12pt padding above/below 44pt buttons + border) stacked on the tab bar. Now a 44pt pill at the top of the page (Reorder · ‹ 1 of 5 ›), in the flow. A floating bottom pill was tried first and rejected: it covered Edit/Delete. Same change at 390pt (one behaviour, not two). |
| 21 | Add child / Edit member sheets (`AddFamilyMemberModal.tsx`, `MemberEditModal.tsx`) | Malcolm, iPhone 2026-11-29: the keyboard covered the Name/Relationship boxes on "Add Malcolm's child" (saving still worked) | 🟢 Resolved — verified on iPhone 2026-11-29 | Root cause: both are bottom-pinned sheets inside a React Native `Modal`, which does not move content out of the keyboard's way. Wrapped both in `KeyboardAvoidingView` (iOS "padding"), the same fix `PickerSheet` already used. Cannot be checked in the browser harness (no on-screen keyboard) — needs Malcolm's iPhone. |
| 22 | Our Story (v2 slice 4: `StorybookScreen.tsx`, `StoryTimelineParts.tsx`, `utils/storyTimeline.ts`) | Replace the "Arrange by" card feed (keepsake card on top) with the approved decade timeline, person filter chips, and the keepsake tile at the BOTTOM (mockup `hf-story`; Malcolm asked 2026-11-29) | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 | Built 2026-11-29. Oldest decade first; dream cars in a final "Someday" group (a wish, not a car the family had); cars with a story get the big photo card, the rest a compact row with "Add the story". Headline = years since the oldest real car · car count. Chips only when 2+ people have cars. Needs Malcolm's Expo Go check. |
| 23 | Our Story → car screen (`MemberEditScreen.tsx`, route `MemberCarousel`) | Tapping a car on Our Story opened that person's FIRST car, not the one tapped (old screen did the same) | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 | Root cause: the route only took `member`. Added optional `carId` (no other caller changes); the screen jumps to it once, after the list loads. Harness: tapping the 2004 Accord now opens on "2 of 3". Needs Malcolm's iPhone check. |
| 24 | Our Story — losing your place | Coming back from a car (or Edit) jumped the list back to the top | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 | Root cause: `useAllFamilyCars` sets `loading` on every refresh, the screen refreshes on every focus, and it replaced everything with a spinner each time (same pattern as slice 3's `useMembers`). Now only the first load shows the spinner. Harness: filter and scroll position kept after Back. |
| 25 | Settings (v2 slice 5: `SettingsScreen.tsx`, `components/settings/SettingsParts.tsx`, `components/settings/MembersSheet.tsx`) | Restyle to the approved mockup `hf-settings`: Nunito title + Done, profile card, Family and Privacy & help groups, Delete button at the bottom; opened from the avatar | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 | Now slides up as a modal (`presentation: 'modal'`, own header) like Add Car. Kept everything the Phase 4 shell did: legal links, support page, report-content / remove-member / deletion EMAIL requests, the red placeholder-email warning and the "photos can be opened by anyone with the link" line (texts unchanged). The inline member list moved into a Members sheet (tap a person → their cars). New: Invite link · Share (same message as the Tree's invite sheet). Profile card → your own cars. "Secure your family" banner built but hidden (two locks: `featureFlags.secureFamilyBannerEnabled` = false AND no add-email action until Phase 5); while hidden, the old "Signed in on this device only…" text sits in its place. Rendered at 390/320 next to the mockup with Supabase faked. |
| 26 | Settings → Invite link (`services/familyInvite.ts`) | Root cause found while adding Share: RootNavigator's family copy keeps the OLD invite token after "Reset invite link" on the Tree (only the Tree screen's own `useFamily()` learns the new one), so sharing from Settings with it would send a dead link | 🟢 Resolved (harness) | Settings reads the live `invite_token` from the server on tap (one small read; members may read their family under RLS 0007). 3 unit tests. Harness: server token changed after start-up → the copied link carried the NEW token. Also: Settings no longer calls `useFamily()` (it re-fetched the family every time Settings opened); it uses the context like every other v2 screen. |
| 27 | Settings — Family name row (`SettingsScreen.tsx`, `components/settings/RenameFamilySheet.tsx`) | Mockup shows "Family name ›" (rename) | 🟢 Resolved — verified on iPhone (Expo Go) 2026-12-20 | Built on the shared family store (row 37). Tap the row → bottom sheet "Family name" (one field pre-filled, 0/40 counter, Save + Cancel; KeyboardAvoidingView). Blank or over 40 characters → message, nothing sent; unchanged → just closes. Save sends ONLY `{ name }` through the existing policy "families can be renamed by their creator or members" (0001_init.sql line 106 — no new RPC/policy/migration). Any member may rename (the server already allows it). After saving: Settings row, profile card ("Owner · …") and the Tree header all show the new name at once, no reload. Server errors show in the sheet. The mockup has no design for the sheet — taste call. Other phones see the new name the next time the app starts (no live sync). |
| 28 | Member car screen (`MemberEditScreen.tsx`, `utils/carCarousel.ts`) | Malcolm, iPhone 2026-11-29: with 3 cars nothing showed there were more — he thought his card held one car until he swiped (the small "‹ 1 of 3 ›" pill at the top did not read as "swipe") | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 | Malcolm chose "peek + dots": with 2+ cars the card is 60pt narrower and centred, so the previous/next car's edge shows on both sides, and ● ○ ○ sits under the card (up to 8 cars; the pill stays). One car = unchanged full-width page. iOS/Android snap with `snapToInterval` (one car per swipe); web uses CSS scroll-snap. Geometry is pure + tested (car k centred at k × interval, last car reachable). Harness 390/320: Next arrow, swipe to the end and a half-swipe all land on the right car, 0 page errors. At 320×568 the dots sit below the fold (the peek still shows). NOT verifiable in the browser: native snap feel, momentum. |
| 29 | Member car screen — losing your place | Coming back from Edit jumped to the FIRST car while the pill still said "2 of 3" | 🟢 Resolved (harness) | Same root cause as rows 22/24 (slice 4): `useCars` sets `loading` on every refresh, the screen refreshes on focus and swapped the list for a spinner, remounting it at car 1. Now only the first load spins. Harness: Edit the 2004 Accord (car 2) → Back → still car 2. |
| 30 | Family Tree car photos (`FamilyTreeCanvas.tsx`, `utils/familyTreeLayout.ts`) | Malcolm, iPhone 2026-11-29: a person with 3 cars showed ONE photo and a dark "+1" tile — the 2nd photo was covered by the "+1". He wants every car visible. | 🟢 Resolved — verified on iPhone (Expo Go) 2026-11-29 | Root cause: a one-person node is 100pt wide, so only 2 photo tiles (44pt) fit, and the "+N" overlay was drawn ON the last tile. Now photos wrap (2 per row for one person, 3 for a couple) and the node grows taller; each generation starts below the tallest node above it, so nothing overlaps. Without extra rows every position is exactly as before (tested). Cap: 12 photos, then "+N" on the 12th, so one big collector can't push the next generation far down — say if you want no cap. 4 new layout tests. |
| 31 | Family Tree → "Reset invite link" error text | Showed "[object Object]" | 🟢 Resolved (UI part) | The Tree's own error helper printed Supabase's error object. One shared `utils/describeError.ts` (message + code) now used by Tree, Add Car and the car screen. The underlying failure is release-gate Phase 2A: migration 0009 (see the progress file, Session 6). |
| 32 | Onboarding (v2 slice 6: `OnboardingScreen.tsx`, `components/onboarding/OnboardingParts.tsx`, `utils/onboarding.ts`) | Build the approved flow A: welcome → family name + your name → guided first car → celebration with Invite (mockups `hf-welcome`, `hf-first-car`; flows board) | 🟢 Resolved — verified on iPhone (Expo Go) 2026-12-14 | Welcome = logo row, three tilted "photo" cards (car icon in each, not the mockup's SVG car — no react-native-svg), headline, "Start our family", "I have an invite", privacy line. The picture shrinks on short phones; the buttons are pinned at the bottom so they are always on screen (320×568: picture at 42%, last line of the body text scrolls). "Name your family" keeps the optional photo (the mockups have no screen for it; kept, not dropped). The first car REUSES the Add Car sheet (route `AddCar` + `onboarding`), not a copy: title "Add your first car", "Skip" instead of "Cancel", full-screen instead of a sheet so a swipe can't skip it by accident. Celebration replaces the "car saved" screen only during onboarding. |
| 33 | Joiner "Where do you fit?" (flow B) | A relative who joins can't see where they fit | 🟢 Resolved — verified on iPhone (Expo Go) 2026-12-14 | After joining: "Whose child are you?" (one chip per member) OR "what are you to {creator}?" (Spouse, Brother, Sister, Mom, Dad, Grandma, Grandpa, Aunt, Uncle, Cousin), or "Skip for now". A parent pick writes the joiner's OWN row exactly like "Add child": `parent_member_id`, `manual`, confirmed. A word writes only `relationship` (the tree already places those words). Uses the existing "members can be updated by family members" policy — no new RPC, policy or migration. Does NOT merge with a placeholder the creator already added (that is "claiming" = Phase 5). Harness: Leo → child of Sue → drawn under Sue with the gold "you" ring; nobody else's row changed. Opening an invite link (`?invite=`, web only) shows "The Keegans invited you" via the existing `lookup_invite` function and hides the 48-character code; a bad/revoked link falls back to "You've been invited" with the code showing. |
| 34 | "Car saved" screen → Invite (`AddCarScreen.tsx` SavedScreen) | Found while building the celebration: it shared RootNavigator's start-up token — dead after "Reset invite link" (same root cause as row 26) | 🟢 Resolved — verified on iPhone (Expo Go) 2026-12-14 | Now `shareLiveInvite` (reads the live token on tap), the same helper as the celebration card. Harness: server token changed after start-up → the copied link carried the NEW token. |
| 35 | App logo (`assets/icon.png`, `adaptive-icon.png`, `splash-icon.png`, `favicon.png`, `logo.png`) | Malcolm, 2026-11-29: "2 of the 3 balls look the same color" (gold 255,193,25 and pale gold 255,215,94) | 🟢 Resolved — verified on iPhone (Expo Go) 2026-12-14 (logo in the app header / Welcome; the home-screen icon itself still needs an EAS build) | Options on the mockups canvas, page "3 · Logo & welcome options". He chose **A · refresh**: centre dot → coral #FF6B4A, right dot → sky #7DD3FC; left gold, blue gradient, road and size unchanged. Done by recolouring ONLY the two dots in the existing files (edge-accurate, no halos, checked at 2× zoom and at favicon size), so nothing else in the icons moved. The app icon itself only shows in a real (EAS/TestFlight) build; Expo Go shows the logo in the app header, Welcome and onboarding screens. |
| 36 | Welcome cars (`OnboardingParts.tsx` PolaroidStack, `assets/welcome/car-*.png`) | Malcolm, 2026-11-29: red/green/blue cartoon cars look outdated | 🟢 Resolved — verified on iPhone (Expo Go) 2026-12-14 | He chose **W2 · through the decades**: Grandpa’s ’77 wagon (burnt orange, wood panel), Mom’s ’96 hatch (teal), My ’24 EV (midnight blue) in one modern illustration style on soft neutral grounds. PNGs @1x/@2x/@3x drawn from the canvas’s `ModernCar` component — image files, NO react-native-svg package. The front card covers the end of "Grandpa’s ’7…" (same as the mockup). Not changed: the car icon used for cars with no photo elsewhere (tree tiles, Add Car preview, celebration) — a possible later round. |
| 37 | Shared family store (v2 slice 7: `state/FamilyProvider.tsx`, `state/familyState.ts`) | Root cause behind rows 26, 27, 34: FOUR screens each held their own copy of the family (`useFamily()` in RootNavigator, Family Tree, Onboarding AND Print preview — the docs only knew of three), so a change made through one copy (reset invite link, rename) didn't reach the others until restart | 🟢 Resolved — verified on iPhone (Expo Go) 2026-12-20 | One `FamilyProvider` (App.tsx, above RootNavigator) holds the family + you. Actions: rename, rotate invite, sync a live-read token, refresh (quiet option), adopt, create, join, reset. `useFamily()` deleted so a second copy can't come back; `useCurrentFamily()` / `useCurrentMember()` keep their names. Trap avoided: create/join only SAVE the family; Onboarding hands it back and RootNavigator `adopt`s it — otherwise a joiner would skip "Where do you fit?". Onboarding no longer re-downloads the family when it finishes, and Print preview no longer downloads it on every open. Kept as a safety net: `fetchCurrentInviteToken` / `shareLiveInvite` — a relative can reset the link on THEIR phone, which no in-app store can know about; what the live read returns now updates the store too (Settings, car-saved, celebration, and a background read when the Tree's invite sheet opens). 20 new unit tests (state rules + name check + live-token hand-off). |
| 38 | Family Tree — people with no place (Tree round 4: `utils/familyTreeLayout.ts` `splitPlacedMembers`, `components/tree/NotOnTreeShelf.tsx`, `components/tree/PlaceMemberSheet.tsx`, `hooks/useMembers.ts` `placeMember`) | Malcolm, iPhone 2026-12-14 ("The Keegan's", 10 people): Ashley, Vivie, V, J and Dad sat in his row, off to the right, with no lines | 🟡 Built 2026-12-20 — harness-verified; needs Malcolm's Expo Go check | Root cause: they have no parent link AND no relationship word the layout knows, so rule 2 of `layoutFamilyTree` put each in generation 0 as its own root — the layout's "don't know" looked like "same row as you". Option A (Malcolm's pick): such people (not the anchor, no usable parent link, unknown/blank word, nobody linked under them) leave the canvas for a "Not on the tree yet · N" shelf above the tree card. Tap one → bottom sheet "Where does {name} fit?" = slice 6's chooser (`Chip`, `JOINER_RELATIONS`, `placementPatch`): "Whose child is {name}?" (only people already on the tree, creator first) or "what is {name} to you/{creator}?". Save writes ONLY that person's row through the existing "members can be updated by family members" policy (0001; 0008 only blocks moving a row to another family) — no new RPC/policy/migration. `placeMember(memberId, …)` now places anyone; loop guard kept (message names the person); also refuses a save that changed no row. They move onto the tree at once. "See {name}'s cars" keeps their cars reachable; "Not now" closes. Sheet has KeyboardAvoidingView. 23 new unit tests. Taste calls: shelf look (dashed avatars, horizontal strip); parents offered = people on the tree only; at 320×568 the shelf costs ~70pt of tree height. |
| 39 | Family Tree zoom buttons (`FamilyTreeCanvas.tsx`) | Malcolm, iPhone 2026-12-14: + / − covered "Dad" | 🟡 Built 2026-12-20 — harness-verified; needs Malcolm's Expo Go check | Root cause: the buttons float over the top-right of the canvas and nothing kept nodes out from under them; a wide top row reached that corner. Now `controlsTopInset` (pure, tested) checks where every node sits when the canvas opens (and, after it has opened, at your real scroll position whenever the tree changes); if any would sit under the buttons, the whole tree starts just low enough to clear them. A normal tree gets 0 extra space, so it still looks like the mockup (vertical column kept). Frozen once you zoom, so nothing jumps under your fingers. Harness: no avatar under the buttons at start or after each placement, 390 and 320. |

*(Add new rows as issues are reported. Keep resolved rows — don't delete
them — so the history of what broke and why stays visible.)*

## Session Log

*(Newest entry at the top. Each entry: date, what was reviewed/changed,
what's still open, anything discovered that changes how a screen should be
approached.)*

- **2026-12-20 — Tree round 4: "Not on the tree yet" shelf + zoom buttons.**
  Rows 38–39. Built on `95b178a` (slice 7, tree `9c0127b`) + the docs
  commit (rows 27/37 verified).
  - Root cause (row 38): a person with no parent link and no known word
    was drawn in the anchor's row as a separate root. Rule kept pure and
    tested (`splitPlacedMembers`); the screen draws only placed people.
  - Placing someone else needs no database change: 0001's "members can be
    updated by family members" covers any row in your family (checked
    0002–0009: never dropped or narrowed; 0008 adds only the family_id
    trigger). Uses the shared family store (`useFamilyStore`), no new
    family fetch.
  - Verified: typecheck 0; lint 0 errors / 5 warnings (unchanged); jest
    153/153 (23 new); web build 0; harness 34/34 at 390/320, 0 page errors
    — 10-person Keegan family with 5 unplaced: shelf shows 5, canvas 5;
    Ashley → Spouse PATCH is `{relationship}` on Ashley's row only and she
    joins Malcolm's node; Vivie → child of Malcolm writes a confirmed
    manual link; Dad → Dad goes up a row; "Not now" saves nothing; "See
    V's cars" opens her cars; shelf disappears when everyone is placed;
    no avatar under the zoom buttons at start or after any placement.
  - NOT verified: the iPhone (sheet feel, horizontal swipe of the shelf
    vs. the tab bar, pinch after the new top space); the update on LIVE
    Supabase (policy exists, only a real save proves it); a second phone
    seeing the placement (it will on next refresh — no live sync).
  - Seen, not changed (pre-existing, separate taste round): with 4+
    children the opening zoom (never under 80%) leaves the first and last
    child half off the card until you pan or pinch.

- **2026-12-20 — slice 7 checked on iPhone; the `__reanimatedLoggerConfig`
  crash explained.** Malcolm, Expo Go: "all good" → rows 27 and 37 flipped
  to verified (docs-only commit, kept separate from Tree round 4).
  - Root cause of the red `__reanimatedLoggerConfig` error seen before the
    check: damaged files in `node_modules` (63 unreadable files inside
    `react-native-reanimated`), almost certainly from OneDrive "Files
    On-Demand" turning local files into cloud-only placeholders. Not a code
    bug — the same commit ran once `npm ci` reinstalled the packages.
  - Fix when it happens again: stop Expo, run `npm ci` in the repo folder,
    then `npx expo start --clear`. Lasting fix (recommended, Malcolm's
    call): move the repo out of OneDrive (e.g. `C:\dev\my-family-of-cars`)
    or mark the folder "Always keep on this device".
  - Not recorded either way: a second phone seeing a rename after restart.

- **2026-12-20 — v2 slice 7: one shared family store + "Family name ›" rename.**
  Rows 27 and 37. Built on `b8e9982` + the docs commit (rows 32–36 verified).
  - Root cause: four separate `useFamily()` copies (Print preview was the
    unknown fourth). Replaced by one `FamilyProvider`; the old hook is gone.
  - Kept `fetchCurrentInviteToken` / `shareLiveInvite` on purpose: they
    now cover resets made on ANOTHER phone, and feed the store.
  - No package, RPC, policy or migration change. Rename uses the 0001
    update policy (confirmed: never dropped or narrowed by 0002–0009).
  - Taste calls: any member may rename (server already allows it); 40
    character limit (DB has none); sheet design is new (mockup shows only
    the row).
  - Verified: typecheck 0; lint 0 errors / 5 warnings (was 6 — the old
    hook's warning left with it; none added); jest 130/130 (20 new); web
    build 0; iOS bundle 0; harness 50/50 at 390/320, 0 page errors —
    rename end-to-end (Tree header changes without reload, no extra family
    download, PATCH body is only `{name}`, blank/too-long/unchanged/server
    error), invite reset "on another phone" appears in the Tree sheet,
    Tree reset → Settings Share copies the new token, joiner still sees
    "Where do you fit?".
  - NOT verified: anything on the iPhone (keyboard over the sheet, sheet
    feel); the rename on LIVE Supabase (the policy exists, but only a real
    save proves it); a second phone seeing the new name after restart.

- **2026-12-14 — slice 6 + logo A / Welcome W2 checked on iPhone.**
  Malcolm, Expo Go: "all good". Rows 32–36 flipped to verified (docs-only
  commit, kept separate from slice 7). Not recorded either way: whether the
  joiner flow (row 33) was tried from a second phone. Still unproven: the
  home-screen app icon (needs an EAS build — Expo Go shows its own).

- **2026-11-29 (night, later) — logo A + Welcome W2.** Rows 35–36.
  Malcolm picked from 4 logo / 3 Welcome options on the mockups canvas
  ("go with your recommendation"). Built on `185020c` (slice 6, pushed).
  - Verified: typecheck 0; lint 0 errors / 6 known warnings; jest 110/110;
    web build 0; iOS bundle 0 (new images bundled); harness 40/40 at
    390/320, 0 page errors; icon files inspected at 2× and favicon size.
  - NOT verified: the Welcome cards on the iPhone (sharpness at @3x is
    expected but unproven); the home-screen app icon (needs an EAS build —
    Expo Go shows its own icon).

- **2026-11-29 (night) — v2 slice 6: Onboarding + joiner "who am I".**
  Rows 32–34. Built on `166d58f` + docs commit (rows 25/28/30 and 0009
  marked verified).
  - Kept: Create family, Join with an invite code, `?invite=` pre-fill,
    `?ref=`/`?campaign=` attribution (inside `createFamily`), on-screen
    errors. Nothing from the old screen was dropped. Old "Join a family"
    copy replaced by the invited/plain join screens.
  - Taste calls: joiner's celebration leads with "Show me on the tree"
    (flow B ends on the tree), Invite is secondary; status badge shows
    the car's real status (mockup always says "First car"); car icon not
    SVG car; optional photo kept on "Name your family"; caption 12pt.
  - Stale-family root cause NOT fixed here (worked around: every invite
    share reads the live token). Recommended as the next small slice.
  - Verified: typecheck 0; lint 0 errors / 6 known warnings; jest
    110/110 (20 new); web build 0; iOS bundle 0; harness 40/40 at
    390/320 with Supabase faked, 0 page errors.
  - NOT verified: anything on the iPhone — keyboard over the inputs,
    full-screen first-car sheet, native share sheet, the joiner flow on a
    real second phone; `lookup_invite` and the joiner's own-row update on
    live Supabase (the policy exists, but only a live join proves it).
    `?invite=` is web-only, and web runs `main` until the v2 merge — on
    the iPhone, test joining with "I have an invite" + pasted code.

- **2026-11-29 (late) — slice 5 iPhone feedback, round 1.** Malcolm:
  Settings applied fine; three findings. Rows 28–31.
  1. Car screen gave no hint of more cars → peek + dots (his choice).
     Also fixed: Back from Edit returned to car 1 (row 29).
  2. Tree showed 1 photo + a "+1" for 3 cars → every car shows; photos
     wrap and nodes/rows grow (his ask: "see thumbnails for all cars").
  3. "Reset invite link" → "[object Object]": the text is fixed here; the
     cause is release-gate (migration 0009, separate commit, needs to be
     run on live Supabase).
  - Also answered: the invite link opens the live web app, which still
    runs `main` (old tabs: Family Tree · Our Story · Add Car, no Tree /
    Members switch). Expected until v2 is merged.
  - Verified: typecheck 0; lint 0 errors / 6 known warnings; jest 90/90;
    web build 0; iOS bundle 0; harness 390/320, 0 page errors.
  - NOT verified: native swipe/snap feel and the dots on the iPhone; the
    taller tree nodes with real photos; 0009 on live.

- **2026-11-29 (night) — v2 slice 5 built: Settings restyle (mockup
  `hf-settings`).** UI track only. Rows 25–27.
  - **Kept (nothing dropped functionally):** Privacy Policy, Terms, Contact
    support (support page), Report content (email), Ask us to remove a
    member (email, now inside the Members sheet), Delete my account & data
    (still an email REQUEST, labelled "Opens an email to support…"), the
    red placeholder-email warning, the photo-link honesty line, version.
  - **Visual only, removed:** leading icons on rows; the member list on the
    main page (moved to the sheet); the support email shown under
    "Support" (only ever appeared once a real address is set — the
    support page shows it).
  - **Release-gate items NOT touched:** `src/config/legal.ts` placeholder,
    legal page text (Phase 4); banner wiring (Phase 5); in-app deletion
    (Phase 6); in-app reports / member removal (Phase 7).
  - **Taste calls:** initials only on the profile card (matches the header
    avatar; a member photo is not shown); rows 48pt tall (mockup ~46) for
    the 44pt tap minimum; Family name read-only (row 27); the "device
    only" note uses warm grey, not the banner's amber, so it does not read
    as a call to action.
  - **Verified:** typecheck 0; lint 0 errors / 6 known warnings; jest
    78/78 (4 new); web build 0; iOS JS bundle 0. Headless Chrome at
    390×844 and 320×568, Supabase faked: open from avatar; Members sheet;
    tap Aunt Kate → her cars in the Tree tab; Share → link with the live
    token; Done closes; 0 page errors. Banner checked in a throwaway
    build with both locks opened (not committed).
  - **NOT verified (iPhone only):** modal slide-up + swipe-down to close;
    the iOS share sheet; mailto opening Mail; Safari for legal pages;
    tapping a person in the Members sheet on iOS (navigation waits for the
    sheet's `onDismiss` — iOS-only code path, the browser can't run it);
    Nunito on device; live Supabase read of `invite_token`.

- **2026-11-29 (evening) — Slice 4 + round 3 verified on iPhone (Expo Go).**
  Malcolm checked commit e786dee: "all good". Our Story: decades oldest
  first, Someday last, keepsake tile at the bottom, header clear of the
  notch, person chips filter, tapping a car opens THAT car, Back keeps
  chip + scroll, "Add the story" and long-press open Edit, photos
  bumper-to-bumper, tab tap scrolls to top. Tree: no blank screen, pinch
  and pan work, +/− still work. Rows 22–24 resolved. The slice 4 taste
  deviations (one chip per person, gold badge, "in the family 5+ years",
  "Add the story" link) were accepted as built. Next: slice 5 (Settings).
- **2026-11-29 (evening) — v2 slice 4 built: Our Story decade timeline,
  person chips, keepsake tile moved to the bottom (branch
  `ui/v2-redesign`).** Rows 22–24. Slice 3 rows 19–21 marked verified
  (Malcolm: slices 1–3 verified on his iPhone in Expo Go, round 2 =
  commit e8929a6). No package or database changes.
  - **Structure:** pure rules in `src/utils/storyTimeline.ts` (decade
    grouping, "Someday" group for dream cars, headline, chips, card
    text); pieces in `src/components/StoryTimelineParts.tsx` reusing
    slice 2's `CarPicture` + `StatusBadge`. `StoryCarCard.tsx` removed
    (only Our Story used it). The screen draws its own title + avatar
    like the Tree tab (native header hidden for this one screen).
  - **Root causes found and fixed:** (1) Our Story called `useFamily()`
    (a Supabase fetch on every mount) → `useCurrentFamily()`. (2) The
    screen blanked on every refresh → lost your place (row 24). (3)
    Tapping a car opened the person's first car (row 23). (4) Found in
    the 320pt screenshots: the timeline was clipped flush against the
    chips, so cards looked like they slid under them → 8pt paper strip.
  - **Deviations from `hf-story` (taste, flag for Malcolm):** one chip
    per person, not couples ("Joe & Rose") — couples only exist as
    display guesses on the tree; full names ("Grandpa Joe"); the status
    badge is the gold one from slice 2 (mockup: indigo "Memory"); the
    line under a car is "Grandpa Joe · in the family 5+ years" because
    the database stores a duration, not "1977 – 1989" (years = a
    migration); compact rows add an "Add the story" link (not in the
    mockup); the "Tell me when printed books are ready" link left Our
    Story (still on the keepsake preview page); "See ones like it for
    sale" and the Edit link left the card (both still on the car
    screen; long-press a card also opens Edit); multi-photo paging on
    the card is gone (first photo shown; all photos on the car screen);
    dream cars sit in a final "Someday" group, not in a decade.
  - **Verified:** typecheck 0; lint 0 errors / 6 known warnings; jest
    74/74 (15 new timeline tests); web build 0; iOS JS bundle 0.
    Headless Chrome at 390×844 and 320×568, Supabase faked, a 5-person
    family with 8 cars (photos, no photos, a long title, a dream car), a
    1-person family (no chips) and an empty family: decades in order,
    Someday last, keepsake tile at the bottom, Malcolm chip filters,
    tapping the 2004 Accord opens "2 of 3", Back keeps the filter and the
    scroll position, "Add the story" opens Edit car; 0 page errors.
  - **NOT verified:** real iPhone (Expo Go) — scroll feel, chip row
    swiping, long-press, safe area at the top with the native header
    gone, Nunito on device; the car screen's jump to the tapped car on a
    real phone (web only here); real Supabase photos.
  - Possible next round (not done): open Edit already scrolled to the
    story box when coming from "Add the story".

- **2026-11-29 (round 3) — FIX: beige blank screen in Expo Go after round 2**
  (commit e8929a6). Metro bundled with no errors; the iPhone showed only
  the paper background.
  - **Root cause:** gestures made with RNGH 3's new hooks
    (`usePinchGesture`) render through a NEW native view,
    `RNGestureHandlerDetector` (see the package's
    `v3/detectors/GestureDetector.tsx`: hook gestures → `NativeDetector`,
    builder gestures → `LegacyGestureDetector`). Expo Go's built-in native
    code could not draw it, and it failed silently. The browser build
    never touches that native view, which is why the harness passed.
  - **Fix:** `Gesture.Pinch()` builder — the same detector path
    react-native-draggable-flatlist (Reorder Cars) already uses on
    Malcolm's iPhone. Gesture built once (`useState` initialiser) and
    reads the latest zoom through a ref updated in a layout effect. One
    scoped lint exception (`react-hooks/refs`, with the reason inline).
  - **Rule for later slices:** do NOT use RNGH 3 hook gestures
    (`use*Gesture`) until a real Expo Go/dev build proves them; use
    `Gesture.*()` builders.
  - **Verified:** typecheck 0; lint 0 errors / 6 known warnings; jest
    59/59; web build 0; iOS bundle 0; harness pinch 44.8 → 78.4 → 28pt,
    0 page errors at 390/320. **NOT verified:** Expo Go on the iPhone
    (the failing environment) — strong evidence only (same path as the
    working Reorder screen).

- **2026-11-29 (later) — slice 3 round 2, from Malcolm's first iPhone look**
  at commit d3c0664. His notes: car icon OK; Add child sheet hidden by the
  keyboard; the tree should show the actual car pictures; "we must have
  the pinch zoom"; long-press edit and "Add child only under me" OK.
  - **Pinch** with react-native-gesture-handler 3 (already installed,
    `GestureHandlerRootView` already in App.tsx — no package change). Plain
    JS (`runOnJS`), scroll paused while two fingers are down, focal-point
    maths in pure tested helpers (`focalScroll`, `stepZoom`, `clampZoom`).
    First built with the new `usePinchGesture` hook → beige blank screen in
    Expo Go; see round 3.
  - **Photos:** 44×30 thumbnails, `contain` (bumper-to-bumper, item #1).
    Pale cars without a photo get a dark tile (silver-on-grey was
    invisible in the first try at 28×20, which was also too small).
  - **Bug found in my own round-1 screenshots:** lines started at a fixed
    node height, so a couple name that wrapped to 2 lines had the line
    drawn through "7 cars". Lines now start under the avatar and run
    behind a white label backing — correct for any label height.
  - **Keyboard:** row 21.
  - **Verified:** typecheck 0; lint 0 errors / 6 known warnings; jest
    59/59 (4 new zoom-maths tests); web build 0; harness 390/320 with
    seeded car photos, 0 page errors; simulated two-finger pinch in
    headless Chrome (touch events): avatar 44.8pt → 78.4pt (140% max) →
    28pt (50% min).
  - **NOT verified:** pinch on a real iPhone (iOS gesture system vs. the
    scroll views — the browser test is only a stand-in), keyboard
    lifting (no keyboard in the harness), real Supabase photos.
  - Our Story keepsake card: stays at the top until slice 4 (mockup
    `hf-story` puts it at the bottom) — Malcolm asked, confirmed in plan.

- **2026-11-29 — v2 slice 3 built: Family Tree generations canvas +
  Members switch, and the 320pt pager fix (branch `ui/v2-redesign`).**
  Rows 19–20. Slices 1–2 marked verified (Malcolm's iPhone check,
  2026-11-29: "all looks good"). No package or database changes (one new
  image asset: `assets/tree-dots(@2x,@3x).png`, the dotted paper tile).
  - **Root causes:** (1) `parent_member_id` is never set by the app, so a
    tree built from it alone is one flat row → relationship-word layout
    (row 19). (2) `useMembers` sets `loading` on every refresh, and the
    screen blanked on it — after adding someone the tree would unmount
    and lose zoom/scroll; now only the first load blanks. (3) The
    Add-member sheet kept the last saved name in its boxes (state only
    cleared on Cancel); it now remounts on every open. Its Save button
    was still the old teal → tokens. (4) 320pt: invite banner wrapped to
    ~110pt on a ~350pt card → one-line banner under 360pt wide. (5) Pager
    bar, row 20.
  - **Deviations from `hf-tree` (taste, flag for Malcolm):** car under
    each name is the car ICON in the newest car's colour (mockup's SVG
    car needs `react-native-svg`); banner copy "N haven't joined yet /
    Send a link so they can add their own cars" (the mockup's "Their
    cars are missing" is not always true); "Add child" appears under YOU
    only; long-press a face to edit (Members view keeps the pencil);
    couples come only from Wife/Husband/Spouse/Partner and Mom/Dad words;
    zoom is +/− buttons + drag (no pinch — would need gesture code; the
    hi-fi mockup shows buttons only). Members view is the existing grid,
    not restyled.
  - **Verified:** typecheck 0; lint 0 errors / 6 known warnings; jest
    55/55 (12 new: layout rules, cycles, bad links, Add child, opening
    zoom); web build 0; iOS JS bundle 0. Headless Chrome at 390×844 and
    320×568 with Supabase faked, 2 families (9 people/15 cars and a
    brand-new 1-person family): tree, zoom out/in, Add child → saved with
    `parent_member_id` = you, `parent_link_confidence` 'manual',
    confirmed, and appears under you; tap a face → their cars; Members
    switch; pager Next; 0 page errors.
  - **NOT verified:** real iPhone — drag/pan feel inside the card,
    long-press, the dotted tile on device, Nunito initials; live Supabase
    insert of a child (RLS allows member inserts by family members, not
    exercised live); how your REAL family's relationship words lay out.
  - Known limit at 320×568: at the readable 80% zoom only ~2½ rows fit
    above the banner; the third row is reached by scrolling the card.

- **2026-11-28 (later) — v2 slice 2 built: Add Car 4-step sheet + Edit
  Car form, unified on root `AddCar` (branch `ui/v2-redesign`).** Rows
  16–18. No package or database changes.
  - **Structure:** all field state and the Year→Make→Model→Trim list
    logic moved into `src/hooks/useCarForm.ts`, so the sheet and the edit
    form share one set of rules. Pieces (rows, chips, swatches, story
    prompts, preview card) in `src/components/carForm/CarFormParts.tsx`.
    Testable rules (step gate, prompts, quick colours) in
    `src/config/carForm.ts`.
  - **Root causes found and fixed:** (1) three routes for one screen →
    one root route (row 18). (2) Add Car called `useFamily()`, which
    refetches from Supabase on every mount; it now reads the new
    `CurrentFamilyContext` (same pattern as the slice 1 avatar).
    (3) Screenshot-found: after picking 1998 the Make list showed the
    classic brands, because Make opened in the same tap as the Year
    pick and still saw the old empty year (stale React state). Year/make
    are now passed in explicitly. (4) At 320pt the step-2 error rendered
    below the fold, so Next looked dead; the error now sits above the
    buttons. (5) Long titles and EPA trims were cut off at 320pt; both
    may wrap to 2 lines.
  - **Deviations from the mockups (taste, flag for Malcolm):** car
    picture is a coloured car ICON on a soft tint, not the SVG drawing
    (needs `react-native-svg` = package decision); Edit shows Year, Make,
    Model as 3 rows instead of one combined "Car" row (fix one field in
    one tap); Driver is chips, not a single row with ›; "In the family
    1998–2004" is the existing duration chips (Under 2 / 2–5 / 5+ yrs),
    because the database stores a duration, not years (changing that =
    a migration); the Fun fact field is kept (not in the mockup) so no
    saved data disappears; story prompts are status-aware ("Why it left"
    only for first cars and memories).
  - **Verified:** typecheck 0; lint 0 errors / 6 known warnings; jest
    43/43 (9 new); web build 0; iOS JS bundle 0. Headless Chrome at
    390×844 and 320×568 (plus 390×1240 for the full edit form) with
    Supabase + EPA faked: onboarding → sheet auto-opens → all 4 steps →
    save → success; edit (save change, remove-confirm); ＋ from Aunt
    Kate pre-selects her; step-2 validation; 0 page errors; the fake
    database received the expected rows.
  - **NOT verified:** real iPhone (Expo Go) — sheet swipe-down, keyboard
    over the story box, photo picker, tap feel; real EPA responses (faked
    here); live Supabase writes/deletes.

- **2026-11-28 — v2 slice 1 built: tokens + Nunito + navigation shell
  (branch `ui/v2-redesign`).** Rows 14–15.
  - **Package change (reviewed and OK'd by Malcolm first):**
    `@expo-google-fonts/nunito ^0.4.2` — 1 package, no dependencies, 8
    lines across package.json + lock. Imported from the per-weight
    subfolders, because the package root `require`s all 16 font files and
    Metro bundles each one; verified only 2 TTFs ship (web and iOS).
  - **Tokens:** `paper`, `paperDeep`, `paperLine`, `goldInk`;
    `background` is now warm paper (#FBF8F3); `font.brandFamily` is
    Nunito Black, new `brandHeavyFamily` (ExtraBold). Removed
    `fontWeight` from the 7 styles using the brand font — with one file
    per weight, web draws a fake bold on top and Android can fall back.
  - **Navigation:** custom tab bar (Tree · ＋ · Our Story); ＋ opens the
    root `AddCar` modal pre-filled via `viewedMemberFromState`; avatar
    (`HeaderAvatar`) on every stack header + Family Tree's own header →
    root `Settings`. After onboarding, Add Car opens on top of the tree.
    Avatar reads the member from `CurrentMemberContext`, NOT `useFamily()`
    — root cause found: `useFamily` fetches from Supabase on every mount,
    so an avatar on each screen would have added a request per screen.
  - **Verified:** typecheck 0; lint 0 errors / 6 known warnings; jest
    34/34 (9 new: initials + ＋ pre-fill logic); web build 0; iOS JS
    bundle 0. Headless Chrome at 390pt and 320pt with Supabase faked:
    onboarding → Add Car auto-opens; Tree; Our Story; member (1 car and
    2 cars); ＋ from Aunt Kate pre-selects Aunt Kate; avatar → Settings;
    tapping the active tab returns to the top; 0 page errors.
  - **NOT verified:** real iPhone (Expo Go): font loading on device,
    safe-area spacing under the home indicator, modal swipe-to-close,
    tap feel of the raised ＋; live Supabase data.
  - Screens not restyled yet (later slices): the bodies of Tree (3),
    Add/Edit Car (2), Our Story (4), Settings (5), Onboarding (6).

- **2026-11-28 — v2 redesign APPROVED as-is (design only, no code yet).**
  Flows: https://claude.ai/artifact/5FANRbaPnocqZXA2K1W4LR · Wireframes and
  iPhone mockups: https://claude.ai/artifact/DtAFXcaQpMRzY6N5Estfmi. Bolt
  mockups were unavailable, so the approved mockups are now the design source
  of truth for Onboarding, Family Tree, Add/Edit Car, Our Story and Settings
  (supersedes item #4's Bolt comparison for those screens). Key changes:
  tabs Tree · centre ＋ · Our Story (architectural: navigation), avatar →
  Settings on every tab (architectural), 4-step Add Car sheet, generations
  tree canvas, decade timeline, "warm family album" look with Nunito display
  font (package change needs review first). Build order and details: project
  doc `claude/ui-v2-direction.md`.

- **2026-11-17 — first real-iPhone feedback (Expo Go, SDK 58 branch).**
  Rows 12 and 13 added and worked. Pattern worth remembering: things that
  look fine in a desktop browser (placeholder grey, typing a year) read
  very differently on a phone. Also fixed in edit mode: clearing trim,
  color, story or fun fact now really clears it (empty fields used to be
  sent as `undefined`, which the update silently skipped).

- **2026-11-16** — Two UI rounds in one session (items #7–#11). Added a
  shared token file (`src/theme/tokens.ts`) so colour, spacing and type
  come from one place; new or reworked screens should import from it.
  **Item #5 is now partly answered:** screens were rendered at 390pt and
  320pt from the real `expo export` web build, driven by a headless
  browser with Supabase and NHTSA responses stubbed and sample data — a
  real rendered check, but with stand-in data and not on a physical
  phone. Screens not yet restyled: keepsake preview, the two member
  pop-ups, car reordering, onboarding (logo only). Bolt mockups were not
  consulted this session (not available in the sandbox) — item #4 stays
  open. Merge note: the 2026-10-04 `CarCard` fix (#6) landed on GitHub
  but had never been pulled locally; its 4:3 photo box is preserved in
  the reworked card.

- **2026-10-04 (continued)** — Audited every photo-rendering component in
  the app (`CarCard.tsx`, `CollectionCarRow.tsx`, `MemberTile.tsx`,
  `CollectionPhotoGallery.tsx`/`StoryCarCard.tsx`) for the same class of
  bug that caused #1–#3: a sizing box built for one context reused
  somewhere it doesn't fit. Found and fixed a real one in `CarCard.tsx`
  (item #6 — see table): a module-load-time `Dimensions.get` call that
  never updated on web window resize, plus a disproportionate fixed-
  height photo box that made car photos render tiny once cropping was
  already fixed. Verified via typecheck/lint/build, all passing.
  **Discovered blocker for #5 (real visual verification):** this dev
  sandbox has no Supabase credentials (`.env` is gitignored, no
  `.env.example` exists), so the live app can't actually be run here —
  it would show the "missing config" error screen, not real screens with
  real car photos. A genuine phone-width screenshot check needs either
  (a) Malcolm running it locally and sharing screenshots, or (b) a safe
  way to share read-only Supabase credentials into this environment, or
  (c) a seeded local/test Supabase project dedicated to this kind of
  verification. Flagging rather than claiming a visual check that didn't
  actually happen.
- **2026-10-04** — File created to formalize UI/UX iteration as its own
  tracked workstream, separate from the App Store release-gate phases.
  Backfilled known-issue history (#1–#3) from prior session work, both
  already resolved and verified via typecheck/build at the time. Added
  #4 and #5 as open follow-ups: a fresh Bolt-reference comparison pass,
  and a real phone-width visual verification step, neither of which has
  been done systematically yet. No screen work done in this entry beyond
  creating the tracker.
