# 01 · Decide and fill the Inspiration tab (P2)

## Problem
A third of the primary navigation leads to "Coming soon". It also overlaps the existing **Ideas** page
(`suggestions.tsx`, photo-based suggestions) reachable from the add menu.

## Options (pick one — open question for the product owner)
1. **Merge into Ideas.** Make the third tab "Ideas" (the existing photo trips + prompts) and remove the
   add-menu entry. Cheapest; no new content.
2. **Offline prompt deck.** A bundled list of prompts ("A sticker of your favourite street food", "Your
   morning commute") grouped by theme, each opening `startNewSticker` with a suggested name/tags. No backend,
   no network, fits the offline-first data model.
3. **Remove the tab** until it has content; keep three destinations (Home, Trophies, add menu).

## Recommended
Option 1 now, option 2 later. Steps for 1: move `suggestions` under `(inspiration)`, keep the header button for
limited photo access, drop "Ideas" from `actions` in `(pages)/_layout.tsx:403-442` and `MENU_PAGES`, rename the
tab label from "Inspiration" (also too long for the pill label, which uses `adjustsFontSizeToFit` at 0.7).

## Checks
Tab bar label width on 320 pt screens, deep links to the old `/suggestions` path, back-stack behaviour from
the add menu.
