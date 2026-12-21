import { Lock } from "lucide-react-native";

import { Icon, Modal, Screen } from "@/components/ui";
import { useLockState } from "@/lib/lock-state";

/**
 * Hides the app while it leaves the screen, so the app switcher's snapshot never shows an unlocked pack or an
 * unlocked app. Shown without animation: iOS takes the snapshot right away.
 */
export function PrivacyCover() {
  const { covered } = useLockState();
  return (
    <Modal visible={covered} animationType="none">
      <Screen center bg="systemGroupedBackground">
        <Icon icon={Lock} size={32} color="secondaryLabel" />
      </Screen>
    </Modal>
  );
}
