import Storage from "expo-sqlite/kv-store";

// Small key-value settings, kept in the same SQLite storage as the rest of the app.
const ARRIVAL_REMINDERS = "arrivalReminders";

const RESUME_ROUTE = "resumeRoute";

/**
 * The page to come back to when the app is restarted by the system while the user is away (sharing a pack to
 * WhatsApp or Telegram can do that). Read once: taking it clears it.
 */
export const setResumeRoute = (href: string | null) =>
  href === null
    ? Storage.removeItemSync(RESUME_ROUTE)
    : Storage.setItemSync(RESUME_ROUTE, href);
export const takeResumeRoute = () => {
  const href = Storage.getItemSync(RESUME_ROUTE);
  if (href !== null) Storage.removeItemSync(RESUME_ROUTE);
  return href;
};

const APP_LOCK = "appLock";
const FACE_ID = "faceId";

export const getAppLock = () => Storage.getItemSync(APP_LOCK) === "on";
export const setAppLock = (enabled: boolean) =>
  Storage.setItemSync(APP_LOCK, enabled ? "on" : "off");

/** Whether biometrics may be used to unlock, besides the PIN. */
export const getFaceId = () => Storage.getItemSync(FACE_ID) === "on";
export const setFaceId = (enabled: boolean) =>
  Storage.setItemSync(FACE_ID, enabled ? "on" : "off");

export const getArrivalReminders = () =>
  Storage.getItemSync(ARRIVAL_REMINDERS) === "on";

export const setArrivalReminders = (enabled: boolean) =>
  Storage.setItemSync(ARRIVAL_REMINDERS, enabled ? "on" : "off");

const EXPORTS = "packExports";

/** How many times a pack was sent to WhatsApp or Telegram from this phone, for the "Show Off" trophy. */
export const getExportCount = () => Number(Storage.getItemSync(EXPORTS) ?? 0) || 0;
export const countExport = () => Storage.setItemSync(EXPORTS, String(getExportCount() + 1));

const INVITES = "invitesJoined";
const WINS = "challengeWins";

/**
 * How many friends joined with this person's invite, as the server last said: kept on the phone so the frames it
 * unlocks work offline. It only ever goes up, so a stale value never takes a frame away.
 */
export const getInvitesJoined = () => Number(Storage.getItemSync(INVITES) ?? 0) || 0;
export const setInvitesJoined = (joined: number) => {
  if (joined > getInvitesJoined()) Storage.setItemSync(INVITES, String(joined));
};

/** Weekly challenges won, as the server last said, for the "Challenge Winner" trophy. */
export const getChallengeWins = () => Number(Storage.getItemSync(WINS) ?? 0) || 0;
export const setChallengeWins = (wins: number) => {
  if (wins > getChallengeWins()) Storage.setItemSync(WINS, String(wins));
};
