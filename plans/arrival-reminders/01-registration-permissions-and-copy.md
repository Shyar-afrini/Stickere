# 01 · Registration, permissions and copy (P1)

## Issues
1. **Nothing calls `syncGeofences()` at launch.** It runs only after a sticker/pack mutation or a toggle. After
   an Android reboot, app update, or iOS region loss, monitoring may be gone until the user edits something.
   Call it once in the root layout after migrations succeed (`_layout.tsx`, after `success`), not in a render
   path.
2. **Revoked permission is invisible.** `syncGeofences` swallows all errors (`geofence.ts:177`) and the toggle
   (`reminders.tsx:24`) reads the stored flag only. On focus, compare with real permissions
   (`getBackgroundPermissionsAsync`, `getPermissionsAsync` for notifications) and show an inline warning with
   an "Open Settings" action when they no longer match.
3. **iOS "Allow While Using" is reported as denied.** `enableArrivalReminders` returns `"location-denied"`
   when background is not granted (`:191`), and the copy says set to "Always". On iOS the second prompt only
   appears once; send the user to Settings and say what changed. Keep the toast but name the exact setting
   ("Location → Always") per platform.
4. **Copy is iOS-specific** on both platforms (`reminders.tsx:64`: "Up to 20 places" is iOS's limit; Android
   allows 100 geofences). Make the number come from `MAX_REGIONS` per platform.
5. **Cooldown map grows forever** (`geofence.ts:24`, key per place, never pruned). Drop entries older than the
   cooldown on each write.
6. **Signature ignores order and permission changes**; fine, but also store the region count so the Reminders
   page can say "Watching 12 places".
7. **Task race:** the task reads the DB while the app may be migrating after an update; wrap the query in
   try/catch and return silently.
8. **Notification tap does nothing.** No `addNotificationResponseReceivedListener`; tapping "You're near X"
   should open the Map focused on that spot (`map.tsx` needs a `spot` param).
9. The notification title uses curly apostrophes and `shortPlace(here[0].locality, …)`: only the first
   sticker's place is named; fine, but localise strings through one `copy.ts` when i18n arrives.
10. Android 14+: foreground-service location type and `RECEIVE_BOOT_COMPLETED` are declared; verify the
    geofence restore after boot actually works on OEMs that kill background apps (Xiaomi, Samsung) and add a
    one-time "battery optimisation" hint.

## Change
Implement 1, 2, 3, 4, 5, 8; add a "status" row to the Reminders page (Active / Needs permission / Off).

## Checks
Reboot, revoke location in Settings, "While Using" only, notifications off, 30 places (20 cap),
sticker moved/deleted while monitoring, enter the same place twice within 6 h.
