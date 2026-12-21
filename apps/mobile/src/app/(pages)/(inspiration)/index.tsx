import { useRouter } from "expo-router";
import { Check, Compass, Flame, Lightbulb, Trophy, Users } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SharedPackRow } from "@/components/shared-pack-row";
import { Box, Button, Icon, Pressable, ScrollView, Text } from "@/components/ui";
import { Duration, Springs, Stagger } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { useActivity } from "@/hooks/use-activity";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { useTheme } from "@/hooks/use-theme";
import { startNewSticker } from "@/lib/add-sticker";
import { getAuthClient } from "@/lib/auth/client";
import { ACCOUNTS_ENABLED } from "@/lib/auth/config";
import { upcomingPrompts } from "@/lib/daily-prompt";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { listSharedPacks } from "@/lib/social/client";
import { daysUntil, themeFor, weekEnd, weekKey } from "@stickere/shared/social/growth";
import { useRemote } from "@/hooks/use-remote";


const DOT = 32;

/** Today's sticker idea, the streak that keeps people coming back, and what friends shared lately. */
export default function InspirationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const theme = useTheme();
  const { prompt, streak, week, isLoading } = useActivity();
  const [starting, setStarting] = useState(false);

  const start = async () => {
    if (starting) return;
    Haptic.tap();
    track("daily_prompt_started");
    setStarting(true);
    try {
      await startNewSticker(router);
    } finally {
      setStarting(false);
    }
  };

  const weekday = new Intl.DateTimeFormat(undefined, { weekday: "narrow" });
  const shortDate = new Intl.DateTimeFormat(undefined, { weekday: "short" });

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.lg,
        paddingBottom: tabInset + Spacing.xl,
        paddingHorizontal: Spacing.lg,
        gap: Spacing.xl,
      }}
    >
      <Box row align="center" gap="md">
        <Box center bg="systemOrange" radius="full" style={{ width: 44, height: 44 }}>
          <Icon icon={Lightbulb} size={22} color="onTint" />
        </Box>
        <Box flex={1}>
          <Text variant="title3" weight="bold">
            Inspiration
          </Text>
          <Text variant="subheadline" color="secondaryLabel">
            A new sticker idea every day
          </Text>
        </Box>
      </Box>

      {/* Today's prompt: the same for everyone, so friends can compare what they made. */}
      <Box bg="secondarySystemGroupedBackground" radius="xl" p="xl" gap="md">
        <Box row align="center" justify="space-between">
          <Text variant="footnote" weight="semibold" color="systemOrange">
            TODAY’S IDEA
          </Text>
          {streak.doneToday && (
            <Animated.View entering={ZoomIn.springify().damping(Springs.snappy.damping).stiffness(Springs.snappy.stiffness)}>
              <Box row align="center" gap="xs" bg="tertiarySystemFill" radius="full" px="sm" py="xs">
                <Icon icon={Check} size={14} color="systemGreen" strokeWidth={2.5} />
                <Text variant="caption1" weight="semibold" color="systemGreen">
                  Done today
                </Text>
              </Box>
            </Animated.View>
          )}
        </Box>
        <Text style={{ fontSize: 48, lineHeight: 56 }} accessibilityElementsHidden importantForAccessibility="no">
          {prompt.emoji}
        </Text>
        <Box gap="xs">
          <Text variant="title2" weight="bold">
            {prompt.title}
          </Text>
          <Text variant="body" color="secondaryLabel">
            {prompt.idea}
          </Text>
        </Box>
        <Button
          title={streak.doneToday ? "Make Another" : "Make This Sticker"}
          variant={streak.doneToday ? "tinted" : "filled"}
          loading={starting}
          onPress={start}
        />
      </Box>

      {/* The streak: days in a row with at least one new sticker. */}
      <Box bg="secondarySystemGroupedBackground" radius="xl" p="xl" gap="lg">
        <Box row align="center" gap="md">
          <Icon icon={Flame} size={28} color={streak.current > 0 ? "systemOrange" : "systemGray2"} />
          <Box flex={1}>
            <Text variant="headline">
              {streak.current > 0
                ? `${streak.current}-day streak`
                : "Start a streak today"}
            </Text>
            <Text variant="footnote" color="secondaryLabel">
              {streak.current > 0 && !streak.doneToday
                ? "Make a sticker today to keep it going."
                : `Longest: ${streak.best} day${streak.best === 1 ? "" : "s"}`}
            </Text>
          </Box>
        </Box>
        <Box row justify="space-between" accessible accessibilityLabel={`Made stickers on ${week.filter((day) => day.done).length} of the last 7 days`}>
          {week.map((day, index) => (
            <Box key={day.day} align="center" gap="xs">
              {isLoading ? (
                <Box radius="full" bg="tertiarySystemFill" style={{ width: DOT, height: DOT }} />
              ) : (
                <Animated.View entering={FadeIn.duration(Duration.standard).delay(index * (Stagger / 4))}>
                  <Box
                    center
                    radius="full"
                    bg={day.done ? "systemOrange" : "tertiarySystemFill"}
                    style={{ width: DOT, height: DOT }}
                  >
                    {day.done && <Icon icon={Check} size={16} color="onTint" strokeWidth={3} />}
                  </Box>
                </Animated.View>
              )}
              <Text variant="caption2" color="secondaryLabel">
                {weekday.format(day.date)}
              </Text>
            </Box>
          ))}
        </Box>
      </Box>

      {ACCOUNTS_ENABLED && <WeeklyChallenge />}

      <Box gap="sm">
        <Text variant="footnote" color="secondaryLabel" style={{ marginHorizontal: Spacing.lg }}>
          COMING UP
        </Text>
        <Box bg="secondarySystemGroupedBackground" radius="lg">
          {upcomingPrompts(new Date()).map(({ day, date, prompt: next }, index) => (
            <Box
              key={day}
              row
              align="center"
              gap="md"
              px="lg"
              py="md"
              style={index > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator } : undefined}
            >
              <Text style={{ width: 40 }} variant="footnote" color="secondaryLabel">
                {shortDate.format(date)}
              </Text>
              <Text accessibilityElementsHidden importantForAccessibility="no">
                {next.emoji}
              </Text>
              <Text style={{ flex: 1 }} numberOfLines={1}>
                {next.title}
              </Text>
            </Box>
          ))}
        </Box>
      </Box>

      {ACCOUNTS_ENABLED && <FromFriends />}
    </ScrollView>
  );
}

/**
 * This week's challenge theme (worked out on the phone, so it shows offline too) and the way in. Friends see each
 * other's entries and vote; entering publicly is a choice made when entering.
 */
function WeeklyChallenge() {
  const router = useRouter();
  const [now] = useState(Date.now);
  const week = weekKey(new Date(now));
  const theme = themeFor(week);
  const daysLeft = daysUntil(weekEnd(week), now);
  return (
    <Box bg="secondarySystemGroupedBackground" radius="xl" p="xl" gap="md">
      <Box row align="center" justify="space-between">
        <Text variant="footnote" weight="semibold" color="systemPurple">
          WEEKLY CHALLENGE
        </Text>
        <Text variant="footnote" color="secondaryLabel">
          {daysLeft === 1 ? "Last day" : `${daysLeft} days left`}
        </Text>
      </Box>
      <Box row align="center" gap="md">
        <Icon icon={Trophy} size={28} color="systemPurple" />
        <Box flex={1} gap="xs">
          <Text variant="title3" weight="bold">
            {theme.title}
          </Text>
          <Text variant="subheadline" color="secondaryLabel">
            {theme.hint}
          </Text>
        </Box>
      </Box>
      <Box row gap="sm">
        <Box flex={1}>
          <Button title="See Entries" variant="tinted" onPress={() => router.push("/(pages)/(packs)/challenge")} />
        </Box>
        <Box flex={1}>
          <Button
            title="Discover"
            variant="plain"
            icon={Compass}
            onPress={() => router.push("/(pages)/(packs)/discover")}
          />
        </Box>
      </Box>
    </Box>
  );
}

const loadFriendPacks = async () => (await listSharedPacks()).filter((pack) => !pack.isMine).slice(0, 3);

/** What friends shared lately, for signed-in people. */
function FromFriends() {
  const router = useRouter();
  const { data: session } = getAuthClient().useSession();
  if (!session) return null;
  return <FriendPacks onFind={() => router.push("/(pages)/(packs)/friends")} onAll={() => router.push("/(pages)/(packs)/shared")} />;
}

function FriendPacks({ onFind, onAll }: { onFind: () => void; onAll: () => void }) {
  const { data } = useRemote(loadFriendPacks);
  if (data === null) return null;
  return (
    <Box gap="sm">
      <Box row align="center" justify="space-between" style={{ marginHorizontal: Spacing.lg }}>
        <Text variant="footnote" color="secondaryLabel">
          FROM FRIENDS
        </Text>
        {data.length > 0 && (
          <Pressable accessibilityRole="button" onPress={onAll} hitSlop={Spacing.md}>
            <Text variant="footnote" color="systemBlue">
              See All
            </Text>
          </Pressable>
        )}
      </Box>
      {data.length === 0 ? (
        <Box bg="secondarySystemGroupedBackground" radius="lg" p="lg" gap="md" align="center">
          <Icon icon={Users} size={28} color="systemGray2" />
          <Text align="center" color="secondaryLabel">
            Packs your friends share show up here.
          </Text>
          <Button title="Find Friends" variant="tinted" onPress={onFind} />
        </Box>
      ) : (
        data.map((pack) => <SharedPackRow key={pack.id} pack={pack} />)
      )}
    </Box>
  );
}
