import { useRouter } from "expo-router";
import { Ban, Flag, UserMinus, UserRound } from "lucide-react-native";
import { useEffect, useState } from "react";
import { RefreshControl, Share } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

import { SignedInGate } from "@/components/signed-in-gate";
import {
  Box,
  Button,
  ListRow,
  ListSection,
  Menu,
  Screen,
  ScrollView,
  Spinner,
  Text,
  TextField,
  Toggle,
  showToast,
  type MenuItem,
} from "@/components/ui";
import { Duration, Springs } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useRemote } from "@/hooks/use-remote";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { registerForFriendNotifications } from "@/lib/push";
import {
  addFriend,
  friendAction,
  getProfile,
  inviteLink,
  listFriends,
  report,
  setHandle,
  updateProfile,
  type FriendAction,
} from "@/lib/social/client";
import { INVITE_REWARDS, MAX_BIO, nextReward } from "@stickere/shared/social/growth";
import { setInvitesJoined } from "@/lib/settings";
import { withFeedback } from "@/lib/social/errors";
import { REPORT_REASONS, isValidHandle, normalizeHandle, type Person } from "@stickere/shared/social/rules";

const load = async () => {
  const [profile, lists] = await Promise.all([getProfile(), listFriends()]);
  return { profile, ...lists };
};

/** Rows arrive and leave with a short fade; their neighbours slide into place. */
const rowEnter = FadeIn.duration(Duration.standard);
const rowExit = FadeOut.duration(Duration.fast);
const rowLayout = LinearTransition.springify()
  .damping(Springs.gentle.damping)
  .stiffness(Springs.gentle.stiffness);

export default function FriendsScreen() {
  return (
    <SignedInGate reason="Sign in to add friends, share packs with them and make stickers together.">
      <Friends />
    </SignedInGate>
  );
}

function Friends() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { data, setData, error, loading, refreshing, refresh, reload } = useRemote(load);
  const [handleInput, setHandleInput] = useState("");
  const [editingHandle, setEditingHandle] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<Person | null>(null);
  const [bio, setBio] = useState<string | null>(null);

  // Friend requests are worth a notification: ask here, where it's clear why.
  useEffect(() => {
    void registerForFriendNotifications();
  }, []);

  // Invite rewards unlock editor frames, which must work offline: keep the count on the phone.
  useEffect(() => {
    if (data) setInvitesJoined(data.profile.invitesJoined);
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

  const run = async (key: string, title: string, action: () => Promise<unknown>) => {
    setBusy(key);
    const out = await withFeedback(title, action);
    setBusy(null);
    if (out !== undefined) await reload();
    return out;
  };

  const act = (person: Person, action: FriendAction, title: string) =>
    run(`${person.id}:${action}`, title, () => friendAction(person.id, action));

  const invite = async () => {
    Haptic.tap();
    const url = inviteLink(data.profile.inviteCode);
    track("friend_invite_shared");
    await Share.share({
      message: `Make stickers with me on Stickerê! Add me as a friend: ${url}`,
      url,
    });
  };

  const add = async () => {
    const handle = normalizeHandle(handleInput);
    if (!isValidHandle(handle)) {
      Haptic.error();
      showToast("Check the Name", "Names are 3 to 20 letters, numbers, dots or underscores.");
      return;
    }
    const status = await run("add", "Couldn’t Add Friend", () => addFriend({ handle }));
    if (status === undefined) return;
    setHandleInput("");
    track("friend_request_sent");
    showToast(status === "friends" ? `You and @${handle} are friends` : `Request sent to @${handle}`);
  };

  const saveHandle = async () => {
    const handle = normalizeHandle(handleInput);
    const profile = await run("handle", "Couldn’t Change Name", () => setHandle(handle));
    if (profile === undefined) return;
    setData({ ...data, profile: profile as typeof data.profile });
    setEditingHandle(false);
    setHandleInput("");
  };

  const saveProfile = async (key: string, changes: { bio?: string; isPublic?: boolean }) => {
    const profile = await run(key, "Couldn’t Update Your Page", () => updateProfile(changes));
    if (profile === undefined) return;
    setData({ ...data, profile: profile as typeof data.profile });
    if (changes.isPublic !== undefined) {
      Haptic.success();
      track("creator_page_public", { isPublic: changes.isPublic });
    }
    if (changes.bio !== undefined) setBio(null);
  };

  const bioDraft = bio ?? data.profile.bio;
  const reward = nextReward(data.profile.invitesJoined);

  const reportItems = (person: Person): MenuItem[] =>
    REPORT_REASONS.map((reason) => ({
      key: reason,
      label: reason,
      onPress: () =>
        void run(`${person.id}:report`, "Couldn’t Send Report", () => report("user", person.id, reason)).then(
          (out) => out !== undefined && showToast("Report Sent", "Thanks. We’ll look into it."),
        ),
    }));

  const menu: MenuItem[] = selected
    ? [
        {
          key: "page",
          label: "View Page",
          icon: UserRound,
          onPress: () =>
            router.push({ pathname: "/(pages)/(packs)/creator/[handle]", params: { handle: selected.handle } }),
        },
        {
          key: "remove",
          label: "Remove Friend",
          icon: UserMinus,
          confirm: `Remove @${selected.handle}?`,
          onPress: () => void act(selected, "remove", "Couldn’t Remove Friend"),
        },
        {
          key: "block",
          label: "Block",
          icon: Ban,
          destructive: true,
          confirm: `Block @${selected.handle}? They can’t find you or see your packs.`,
          onPress: () => void act(selected, "block", "Couldn’t Block"),
        },
        { key: "report", label: "Report", icon: Flag, destructive: true, items: reportItems(selected) },
      ]
    : [];

  return (
    <Screen>
      <ScrollView
        gap="xl"
        py="lg"
        contentContainerStyle={{ paddingTop: headerInset + Spacing.sm, paddingBottom: tabInset + Spacing.xl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={headerInset} />}
      >
        <ListSection
          title="You"
          footer="Friends find you by this name. Your email is never shown."
        >
          {editingHandle ? (
            <TextField
              placeholder="@name"
              accessibilityLabel="Your friend name"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              value={handleInput}
              onChangeText={setHandleInput}
              onSubmitEditing={saveHandle}
              returnKeyType="done"
            />
          ) : (
            <ListRow label={`@${data.profile.handle}`} detail={data.profile.name} />
          )}
          {editingHandle ? (
            <ListRow
              label="Save Name"
              tinted
              loading={busy === "handle"}
              onPress={isValidHandle(normalizeHandle(handleInput)) ? saveHandle : undefined}
            />
          ) : (
            <ListRow
              label="Change Name"
              tinted
              onPress={() => {
                setHandleInput(data.profile.handle);
                setEditingHandle(true);
              }}
            />
          )}
        </ListSection>

        <Box px="lg">
          <Button title="Invite Friends" onPress={invite} />
        </Box>

        <ListSection
          title="Invite Rewards"
          footer={
            reward
              ? `Friends who join Stickerê with your invite unlock sticker frames. ${reward.remaining} more for the ${reward.label}.`
              : "You unlocked every frame. Thanks for bringing friends!"
          }
        >
          {INVITE_REWARDS.map((item) => {
            const unlocked = data.profile.invitesJoined >= item.joins;
            return (
              <ListRow
                key={item.frame}
                label={item.label}
                detail={
                  unlocked
                    ? "Unlocked"
                    : `${Math.min(data.profile.invitesJoined, item.joins)} of ${item.joins} friend${item.joins === 1 ? "" : "s"}`
                }
              />
            );
          })}
        </ListSection>

        <ListSection
          title="Creator Page"
          footer={
            data.profile.isPublic
              ? "Anyone can see your page and your public packs. Friends-only packs stay with friends."
              : "Only friends can see your page. Make it public to show your packs in Discover."
          }
        >
          <ListRow
            label="Public Creator Page"
            trailing={
              <Toggle
                value={data.profile.isPublic}
                onValueChange={(isPublic) => void saveProfile("public", { isPublic })}
                disabled={busy !== null}
              />
            }
          />
          <TextField
            placeholder="A short bio"
            accessibilityLabel="Your bio"
            value={bioDraft}
            maxLength={MAX_BIO}
            onChangeText={setBio}
            onSubmitEditing={() => void saveProfile("bio", { bio: bioDraft })}
            returnKeyType="done"
          />
          {bio !== null && bio !== data.profile.bio && (
            <ListRow
              label="Save Bio"
              tinted
              loading={busy === "bio"}
              onPress={() => void saveProfile("bio", { bio: bioDraft })}
            />
          )}
          <ListRow
            label="View My Page"
            tinted
            onPress={() =>
              router.push({ pathname: "/(pages)/(packs)/creator/[handle]", params: { handle: data.profile.handle } })
            }
          />
        </ListSection>

        <ListSection title="Add by Name">
          <TextField
            placeholder="@name"
            accessibilityLabel="Friend’s name"
            autoCapitalize="none"
            autoCorrect={false}
            value={editingHandle ? "" : handleInput}
            editable={!editingHandle}
            onChangeText={setHandleInput}
            onSubmitEditing={add}
            returnKeyType="send"
          />
          <ListRow
            label="Send Request"
            tinted
            loading={busy === "add"}
            onPress={!editingHandle && handleInput.trim() ? add : undefined}
          />
        </ListSection>

        {data.incoming.length > 0 && (
          <Animated.View entering={rowEnter} exiting={rowExit} layout={rowLayout}>
            <ListSection title="Requests">
              {data.incoming.map((person) => (
                <ListRow
                  key={person.id}
                  label={person.name}
                  detail={`@${person.handle}`}
                  loading={busy?.startsWith(person.id) ?? false}
                  trailing={
                    <Box row gap="sm">
                      <Button title="Decline" variant="plain" onPress={() => void act(person, "decline", "Couldn’t Decline")} />
                      <Button title="Accept" variant="tinted" onPress={() => void act(person, "accept", "Couldn’t Accept")} />
                    </Box>
                  }
                />
              ))}
            </ListSection>
          </Animated.View>
        )}

        <Animated.View layout={rowLayout}>
          <ListSection
            title="Friends"
            footer={
              data.friends.length === 0
                ? "Invite friends or add them by name. Friends see the packs you share with them."
                : "Tap a friend to remove, block or report them."
            }
          >
            {data.friends.length === 0 ? (
              <ListRow label="No friends yet" />
            ) : (
              data.friends.map((person) => (
                <ListRow
                  key={person.id}
                  label={person.name}
                  detail={`@${person.handle}`}
                  loading={busy?.startsWith(person.id) ?? false}
                  onPress={() => {
                    Haptic.tap();
                    setSelected(person);
                  }}
                />
              ))
            )}
          </ListSection>
        </Animated.View>

        {data.outgoing.length > 0 && (
          <Animated.View entering={rowEnter} exiting={rowExit} layout={rowLayout}>
            <ListSection title="Sent">
              {data.outgoing.map((person) => (
                <ListRow
                  key={person.id}
                  label={person.name}
                  detail={`@${person.handle} · Waiting`}
                  loading={busy === `${person.id}:cancel`}
                  trailing={
                    <Button title="Cancel" variant="plain" onPress={() => void act(person, "cancel", "Couldn’t Cancel")} />
                  }
                />
              ))}
            </ListSection>
          </Animated.View>
        )}

        {data.blocked.length > 0 && (
          <Animated.View entering={rowEnter} exiting={rowExit} layout={rowLayout}>
            <ListSection title="Blocked" footer="Blocked people can’t find you, send requests or see your packs.">
              {data.blocked.map((person) => (
                <ListRow
                  key={person.id}
                  label={person.name}
                  detail={`@${person.handle}`}
                  loading={busy === `${person.id}:unblock`}
                  trailing={
                    <Button title="Unblock" variant="plain" onPress={() => void act(person, "unblock", "Couldn’t Unblock")} />
                  }
                />
              ))}
            </ListSection>
          </Animated.View>
        )}
      </ScrollView>

      <Menu
        open={selected !== null}
        title={selected ? `@${selected.handle}` : ""}
        items={menu}
        onClose={() => setSelected(null)}
      />
    </Screen>
  );
}
