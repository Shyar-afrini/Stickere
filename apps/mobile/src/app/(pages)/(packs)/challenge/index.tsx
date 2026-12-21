import { useRouter } from "expo-router";
import { Crown, Flag, Heart, MoreHorizontal, Trash2, Trophy, type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, useWindowDimensions } from "react-native";
import Animated, { FadeInDown, LinearTransition, ZoomIn } from "react-native-reanimated";

import { RemoteImage } from "@/components/shared-sticker-image";
import { SignedInGate } from "@/components/signed-in-gate";
import {
  Box,
  Button,
  Icon,
  Menu,
  Pressable,
  Screen,
  ScrollView,
  Spinner,
  TabStrip,
  Text,
  showToast,
  type MenuItem,
} from "@/components/ui";
import { Duration, Springs, Stagger } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useRemote } from "@/hooks/use-remote";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { setChallengeWins } from "@/lib/settings";
import { report } from "@/lib/social/client";
import { withFeedback } from "@/lib/social/errors";
import { daysUntil, entryImagePath, type ChallengeEntryInfo, type ChallengeScope } from "@stickere/shared/social/growth";
import { getChallenge, setVote, withdrawEntry } from "@/lib/social/growth-client";
import { REPORT_REASONS } from "@stickere/shared/social/rules";

const COLUMNS = 2;
const SCOPES: { key: ChallengeScope; label: string }[] = [
  { key: "friends", label: "Friends" },
  { key: "everyone", label: "Everyone" },
];
const layout = LinearTransition.springify().damping(Springs.gentle.damping).stiffness(Springs.gentle.stiffness);

/** This week's challenge: the theme, your entry, everyone's entries to vote on, and last week's winner. */
export default function ChallengeScreen() {
  return (
    <SignedInGate reason="Sign in to enter the weekly challenge and vote for your friends’ stickers.">
      <Challenge />
    </SignedInGate>
  );
}

function Challenge() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { width } = useWindowDimensions();
  const [scope, setScope] = useState<ChallengeScope>("friends");
  const load = useCallback(() => getChallenge(scope), [scope]);
  const { data, setData, error, loading, refreshing, refresh, reload } = useRemote(load);
  const [menuFor, setMenuFor] = useState<ChallengeEntryInfo | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [now] = useState(Date.now);
  const cell = (width - 2 * Spacing.lg - (COLUMNS - 1) * Spacing.md) / COLUMNS;

  // Remembered on the phone for the "Challenge Winner" trophy.
  useEffect(() => {
    if (data) setChallengeWins(data.wins);
  }, [data]);

  if (loading) {
    return (
      <Screen center>
        <Spinner />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen center px="xxxl" gap="md">
        <Text align="center" color="secondaryLabel">
          {error}
        </Text>
        <Button title="Try Again" variant="tinted" onPress={() => void reload()} />
      </Screen>
    );
  }

  const { challenge, entries, myEntry, lastWinner, wins } = data;
  const daysLeft = daysUntil(new Date(challenge.endsAt), now);

  /** Votes show at once; a failure puts them back. */
  const toggleVote = async (entry: ChallengeEntryInfo) => {
    const voted = !entry.votedByMe;
    Haptic.selection();
    const patch = (votedByMe: boolean, votes: number) =>
      setData((current) =>
        current && {
          ...current,
          entries: current.entries.map((item) => (item.id === entry.id ? { ...item, votedByMe, votes } : item)),
        },
      );
    patch(voted, entry.votes + (voted ? 1 : -1));
    const out = await withFeedback("Couldn’t Vote", () => setVote(entry.id, voted));
    if (!out) {
      patch(entry.votedByMe, entry.votes);
      return;
    }
    patch(out.votedByMe, out.votes);
    track("challenge_voted", { voted });
  };

  const withdraw = async () => {
    if (!myEntry) return;
    setWithdrawing(true);
    const out = await withFeedback("Couldn’t Withdraw", () => withdrawEntry(myEntry.id));
    setWithdrawing(false);
    if (out === undefined) return;
    showToast("Entry Withdrawn");
    await reload();
  };

  const menu: MenuItem[] = menuFor
    ? [
        {
          key: "report",
          label: "Report",
          icon: Flag,
          destructive: true,
          items: REPORT_REASONS.map((reason) => ({
            key: reason,
            label: reason,
            onPress: () =>
              void withFeedback("Couldn’t Send Report", () => report("entry", menuFor.id, reason)).then(
                (out) => out !== undefined && showToast("Report Sent", "Thanks. We’ll look into it."),
              ),
          })),
        },
      ]
    : [];

  return (
    <Screen>
      <ScrollView
        gap="xl"
        contentContainerStyle={{
          paddingTop: headerInset + Spacing.lg,
          paddingBottom: tabInset + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={headerInset} />}
      >
        <Box bg="secondarySystemGroupedBackground" radius="xl" p="xl" gap="md">
          <Box row align="center" justify="space-between">
            <Text variant="footnote" weight="semibold" color="systemPurple">
              THIS WEEK
            </Text>
            <Text variant="footnote" color="secondaryLabel">
              {daysLeft === 1 ? "Last day" : `${daysLeft} days left`}
            </Text>
          </Box>
          <Box gap="xs">
            <Text variant="title2" weight="bold">
              {challenge.title}
            </Text>
            <Text variant="body" color="secondaryLabel">
              {challenge.hint}
            </Text>
          </Box>
          {myEntry ? (
            <Box row align="center" gap="md">
              <Box bg="tertiarySystemFill" radius="md" p="xs">
                <RemoteImage
                  path={entryImagePath(myEntry.id)}
                  cacheKey={myEntry.id}
                  style={{ width: 64, height: 64 }}
                />
              </Box>
              <Box flex={1} gap="xs">
                <Text variant="headline">Your Entry</Text>
                <Text variant="footnote" color="secondaryLabel">
                  {myEntry.hidden
                    ? "Hidden after reports, until it’s reviewed."
                    : `${myEntry.votes} vote${myEntry.votes === 1 ? "" : "s"} · ${myEntry.visibility === "public" ? "Everyone" : "Friends"}`}
                </Text>
              </Box>
              <Button
                title="Withdraw"
                variant="plain"
                icon={Trash2}
                loading={withdrawing}
                onPress={withdraw}
              />
            </Box>
          ) : null}
          <Button
            title={myEntry ? "Replace My Entry" : "Enter a Sticker"}
            variant={myEntry ? "tinted" : "filled"}
            onPress={() => router.push("/(pages)/(packs)/challenge/enter")}
          />
          {wins > 0 && (
            <Box row align="center" gap="sm">
              <Icon icon={Trophy} size={16} color="systemYellow" />
              <Text variant="footnote" color="secondaryLabel">
                You won {wins === 1 ? "a challenge" : `${wins} challenges`} among your friends.
              </Text>
            </Box>
          )}
        </Box>

        {lastWinner && (
          <Animated.View entering={FadeInDown.duration(Duration.slow)}>
            <Box bg="secondarySystemGroupedBackground" radius="xl" p="lg" row align="center" gap="md">
              <RemoteImage
                path={entryImagePath(lastWinner.entry.id)}
                cacheKey={lastWinner.entry.id}
                style={{ width: 56, height: 56 }}
              />
              <Box flex={1} gap="xs">
                <Box row align="center" gap="xs">
                  <Icon icon={Crown} size={14} color="systemYellow" />
                  <Text variant="footnote" weight="semibold" color="secondaryLabel">
                    LAST WEEK · {lastWinner.challenge.title.toUpperCase()}
                  </Text>
                </Box>
                <Text variant="headline">
                  {lastWinner.entry.isMine ? "You won!" : `@${lastWinner.entry.author.handle} won`}
                </Text>
                <Text variant="footnote" color="secondaryLabel">
                  {lastWinner.entry.votes} vote{lastWinner.entry.votes === 1 ? "" : "s"}
                </Text>
              </Box>
            </Box>
          </Animated.View>
        )}

        <Box gap="md">
          <TabStrip
            tabs={SCOPES}
            value={scope}
            onChange={(next) => {
              Haptic.selection();
              setScope(next);
            }}
          />
          {entries.length === 0 ? (
            <Box bg="secondarySystemGroupedBackground" radius="lg" p="xl" gap="sm" align="center">
              <Icon icon={Trophy} size={28} color="systemGray2" />
              <Text align="center" color="secondaryLabel">
                {scope === "friends"
                  ? "No entries from friends yet. Be the first!"
                  : "No entries yet this week. Be the first!"}
              </Text>
            </Box>
          ) : (
            <Box row style={{ flexWrap: "wrap", gap: Spacing.md }}>
              {entries.map((entry, index) => (
                <Animated.View
                  key={entry.id}
                  layout={layout}
                  entering={FadeInDown.duration(Duration.slow).delay(Math.min(index, 6) * (Stagger / 3))}
                  style={{ width: cell }}
                >
                  <EntryCard
                    entry={entry}
                    size={cell}
                    onVote={() => void toggleVote(entry)}
                    onMore={() => {
                      Haptic.tap();
                      setMenuFor(entry);
                    }}
                  />
                </Animated.View>
              ))}
            </Box>
          )}
          <Text variant="footnote" color="secondaryLabel" style={{ marginHorizontal: Spacing.lg }}>
            {scope === "friends"
              ? "Entries from you and your friends. The one with the most votes wins the week."
              : "Your friends’ entries, plus entries people chose to show to everyone."}
          </Text>
        </Box>
      </ScrollView>
      <Menu
        open={menuFor !== null}
        title={menuFor ? `@${menuFor.author.handle}` : ""}
        items={menu}
        onClose={() => setMenuFor(null)}
      />
    </Screen>
  );
}

function EntryCard({
  entry,
  size,
  onVote,
  onMore,
}: {
  entry: ChallengeEntryInfo;
  size: number;
  onVote: () => void;
  onMore: () => void;
}) {
  return (
    <Box bg="secondarySystemGroupedBackground" radius="lg" p="md" gap="sm">
      <RemoteImage
        path={entryImagePath(entry.id)}
        cacheKey={entry.id}
        style={{ width: size - 2 * Spacing.md, height: size - 2 * Spacing.md }}
      />
      <Box row align="center" gap="xs">
        <Text variant="footnote" weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
          {entry.isMine ? "You" : `@${entry.author.handle}`}
        </Text>
        {!entry.isMine && <SmallButton icon={MoreHorizontal} label="More" onPress={onMore} />}
      </Box>
      <Pressable
        feedback="scale"
        accessibilityRole="button"
        accessibilityLabel={entry.isMine ? `${entry.votes} votes` : entry.votedByMe ? "Remove Vote" : "Vote"}
        accessibilityState={{ selected: entry.votedByMe, disabled: entry.isMine }}
        disabled={entry.isMine}
        onPress={onVote}
        hitSlop={Spacing.xs}
      >
        <Box
          row
          align="center"
          justify="center"
          gap="xs"
          radius="full"
          py="xs"
          bg={entry.votedByMe ? "systemPink" : "tertiarySystemFill"}
          style={{ minHeight: 36 }}
        >
          {/* A fresh key replays the pop each time the vote changes. */}
          <Animated.View
            key={`${entry.votedByMe}`}
            entering={ZoomIn.springify().damping(Springs.snappy.damping).stiffness(Springs.snappy.stiffness)}
          >
            <Icon
              icon={Heart}
              size={16}
              color={entry.votedByMe ? "onTint" : "systemPink"}
              filled={entry.votedByMe}
            />
          </Animated.View>
          <Text variant="subheadline" weight="semibold" color={entry.votedByMe ? "onTint" : "label"}>
            {entry.votes}
          </Text>
        </Box>
      </Pressable>
    </Box>
  );
}

function SmallButton({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={Spacing.md}>
      <Icon icon={icon} size={18} color="secondaryLabel" />
    </Pressable>
  );
}
