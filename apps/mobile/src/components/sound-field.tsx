import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useRef, useState } from "react";

import { ListRow, ListSection, showToast } from "@/components/ui";
import { Haptic } from "@/lib/haptics";
import { openAppSettings } from "@/lib/platform";
import { MAX_SOUND_MS } from "@stickere/shared/sound/format";
import {
  SOUND_ERROR_TEXT,
  SoundError,
  encodeSound,
  type EncodedSound,
} from "@/lib/sound/sticker-sound";
import { withSystemUI } from "@/lib/system-ui";

/** The sound a sticker has: a stored or freshly encoded Opus file and its length. */
export type StickerSound = EncodedSound;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/**
 * The "Sound" tab of the sticker sheet: record up to 10 s, or import a voice note, then preview or remove it.
 * Recordings are encoded to WhatsApp's format by the server before they are offered as the sticker's sound.
 */
export function SoundField({
  value,
  onChange,
  onBusyChange,
}: {
  value: StickerSound | null;
  onChange: (sound: StickerSound | null) => void;
  /** True while recording or encoding, so the sheet can hold its save button. */
  onBusyChange: (busy: boolean) => void;
}) {
  // Stopped by hand or at the 10 s limit: either way the finished recording is encoded once.
  const finished = useRef<(uri: string) => void>(undefined);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    if (status.isFinished && status.url) finished.current?.(status.url);
  });
  const recording = useAudioRecorderState(recorder, 100);
  const player = useAudioPlayer(value ? { uri: value.uri } : null);
  const playback = useAudioPlayerStatus(player);
  const [encoding, setEncoding] = useState(false);

  const busy = recording.isRecording || encoding;
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  const encode = async (uri: string) => {
    setEncoding(true);
    try {
      onChange(await encodeSound(uri));
      Haptic.success();
    } catch (error) {
      Haptic.error();
      showToast(
        "Couldn’t Add Sound",
        error instanceof SoundError
          ? SOUND_ERROR_TEXT[error.code]
          : SOUND_ERROR_TEXT.UNKNOWN,
      );
    } finally {
      setEncoding(false);
    }
  };

  useEffect(() => {
    finished.current = (uri) => {
      void setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      void encode(uri);
    };
  });

  const startRecording = async () => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      showToast(
        "Microphone Access Needed",
        "Allow microphone access in Settings to record a sound for this sticker.",
        { label: "Settings", onPress: () => openAppSettings() },
      );
      return;
    }
    player.pause();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    Haptic.tap();
    // Stops on its own at WhatsApp's 10 s limit.
    recorder.record({ forDuration: MAX_SOUND_MS / 1000 });
  };

  const stopRecording = async () => {
    await recorder.stop();
    Haptic.tap();
  };

  const importVoiceNote = async () => {
    const result = await withSystemUI(() =>
      DocumentPicker.getDocumentAsync({
        type: "audio/*",
        copyToCacheDirectory: true,
      }),
    );
    if (result.canceled) return;
    await encode(result.assets[0].uri);
  };

  const togglePreview = () => {
    if (playback.playing) {
      player.pause();
      return;
    }
    player.seekTo(0);
    player.play();
  };

  if (recording.isRecording) {
    return (
      <ListSection footer="Recording stops by itself at 10 seconds.">
        <ListRow
          label="Stop Recording"
          detail={`${seconds(recording.durationMillis)} of ${seconds(MAX_SOUND_MS)}`}
          tinted
          onPress={() => void stopRecording()}
        />
      </ListSection>
    );
  }

  if (value) {
    return (
      <ListSection footer="Plays when someone taps this sticker in WhatsApp. Telegram packs don’t carry sounds.">
        <ListRow
          label={playback.playing ? "Stop Preview" : "Play Sound"}
          detail={seconds(value.durationMs)}
          tinted
          onPress={togglePreview}
        />
        <ListRow
          label="Record Again"
          loading={encoding}
          onPress={() => void startRecording()}
        />
        <ListRow
          label="Remove Sound"
          onPress={() => {
            player.pause();
            Haptic.tap();
            onChange(null);
          }}
        />
      </ListSection>
    );
  }

  return (
    <ListSection footer="Up to 10 seconds. Only use sounds you made or have the right to use.">
      <ListRow
        label={encoding ? "Preparing Sound…" : "Record a Sound"}
        loading={encoding}
        tinted
        onPress={encoding ? undefined : () => void startRecording()}
      />
      <ListRow
        label="Import a Voice Note…"
        detail="The first 10 seconds are used."
        onPress={encoding ? undefined : () => void importVoiceNote()}
      />
    </ListSection>
  );
}
