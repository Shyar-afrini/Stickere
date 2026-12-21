import { and, isNotNull } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { Stack, useRouter } from "expo-router";
import { Gift, MapPin, MapPinPlus } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import MapView, { Marker } from "react-native-maps";

import { RemoteImage } from "@/components/shared-sticker-image";
import { StampMark } from "@/components/stamp";
import {
  Box,
  Drawer,
  EmptyState,
  HeaderButton,
  Icon,
  Image,
  Menu,
  Pressable,
  Screen,
  Text,
  showToast,
  type MenuItem,
} from "@/components/ui";
import { db } from "@/db";
import { inOpenPack } from "@/db/filters";
import { stickers, type Sticker } from "@/db/schema";
import { useDrops } from "@/hooks/use-drops";
import { TAB_BAR_SIDE_MARGIN, useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { useTheme } from "@/hooks/use-theme";
import { ACCOUNTS_ENABLED } from "@/lib/auth/config";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { currentPosition, saveCollectedDrop } from "@/lib/social/drops";
import { withFeedback } from "@/lib/social/errors";
import { dropImagePath, type DropInfo } from "@stickere/shared/social/growth";
import { collectDrop, pickUpDrop } from "@/lib/social/growth-client";
import { shortPlace } from "@/lib/location";
import { getStickerUri } from "@/lib/sticker-storage";

type Spot = {
  key: string;
  latitude: number;
  longitude: number;
  stickers: Sticker[];
};

const SHOWN = 3;
/** Drawer: handle + header + one row of stickers when closed; at most this tall when open. */
const CELL = 84;
const PEEK_HEIGHT = 40 + 26 + CELL + 8 + 14;
const OPEN_HEIGHT = 520;
/** A touch that moves less than this (points) counts as a tap, not a map drag. */
const TAP_SLOP = 10;
const WIDTHS = [66, 54, 48];
const PLACEMENT = [
  { x: 0, y: 0, rotate: "-4deg" },
  { x: 42, y: 22, rotate: "6deg" },
  { x: -8, y: 50, rotate: "-8deg" },
];

/** Stickers made from photos taken in the same ~100 m share one spot. */
function groupIntoSpots(list: Sticker[]): Spot[] {
  const spots = new Map<string, Spot>();
  for (const sticker of list) {
    const key = `${sticker.latitude!.toFixed(3)},${sticker.longitude!.toFixed(3)}`;
    const spot = spots.get(key);
    if (spot) spot.stickers.push(sticker);
    else
      spots.set(key, {
        key,
        latitude: sticker.latitude!,
        longitude: sticker.longitude!,
        stickers: [sticker],
      });
  }
  return [...spots.values()];
}

function SpotMarker({ spot }: { spot: Spot }) {
  const shown = spot.stickers.slice(0, SHOWN);
  const extra = spot.stickers.length - SHOWN;

  return (
    <Box style={{ width: 120, height: 130 }}>
      {shown.map((sticker, index) => (
        <Box
          key={sticker.id}
          style={{
            position: "absolute",
            left: PLACEMENT[index].x,
            top: PLACEMENT[index].y,
            transform: [{ rotate: PLACEMENT[index].rotate }],
          }}
        >
          <StampMark sticker={sticker} width={WIDTHS[index]} />
        </Box>
      ))}
      {extra > 0 && (
        <Box
          center
          bg="systemBlue"
          radius="full"
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            minWidth: 26,
            height: 26,
            paddingHorizontal: 6,
          }}
        >
          <Text variant="caption1" weight="bold" color="onTint">
            +{extra}
          </Text>
        </Box>
      )}
    </Box>
  );
}

const DROP = 48;

/** A friend's sticker waiting to be found (a gift until collected), or one the user left or already found. */
function DropMarker({ drop }: { drop: DropInfo }) {
  const theme = useTheme();
  const open = drop.isMine || drop.collected;
  return (
    <Box
      center
      radius="full"
      bg={open ? "secondarySystemGroupedBackground" : "systemPurple"}
      style={{ width: DROP, height: DROP, borderWidth: 3, borderColor: theme.systemBackground }}
    >
      {open ? (
        <RemoteImage path={dropImagePath(drop.id)} cacheKey={drop.id} style={{ width: DROP - 12, height: DROP - 12 }} />
      ) : (
        <Icon icon={Gift} size={22} color="onTint" />
      )}
    </Box>
  );
}

/** Map of where each sticker's photo was taken, and the stickers friends left around. */
export default function StickerMap() {
  const router = useRouter();
  const tabInset = useTabBarInset();
  const { height: windowHeight } = useWindowDimensions();
  const { data } = useLiveQuery(
    db
      .select()
      .from(stickers)
      .where(
        and(
          inOpenPack(),
          isNotNull(stickers.latitude),
          isNotNull(stickers.longitude),
        ),
      ),
  );
  const spots = useMemo(() => groupIntoSpots(data), [data]);
  const drops = useDrops();
  const dropList = useMemo(() => drops.data ?? [], [drops.data]);
  const [dropMenu, setDropMenu] = useState<DropInfo | null>(null);
  // While collecting, the user waits for the location and the download: other drops wait too.
  const [collecting, setCollecting] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string>();
  const touchStart = useRef({ x: 0, y: 0 });
  const [dismissing, setDismissing] = useState(false);
  const selected = spots.find((spot) => spot.key === selectedKey);

  // Custom markers are drawn once, then frozen: redrawing them every frame is slow on Android.
  const signature = [
    ...spots.map((spot) => `${spot.key}:${spot.stickers.map((s) => s.id)}`),
    ...dropList.map((drop) => `${drop.id}:${drop.collected}`),
  ].join("|");
  const [settled, setSettled] = useState("");
  const tracking = settled !== signature;
  useEffect(() => {
    const timer = setTimeout(() => setSettled(signature), 1500);
    return () => clearTimeout(timer);
  }, [signature]);

  const region = useMemo(() => {
    const points = [...spots, ...dropList];
    if (points.length === 0) return undefined;
    const lats = points.map((point) => point.latitude);
    const lons = points.map((point) => point.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLon + maxLon) / 2,
      latitudeDelta: Math.max((maxLat - minLat) * 1.6, 0.01),
      longitudeDelta: Math.max((maxLon - minLon) * 1.6, 0.01),
    };
  }, [spots, dropList]);

  const canDrop = ACCOUNTS_ENABLED && drops.signedIn;
  const leave = () => router.push("/(pages)/(packs)/drop");
  const header = (
    <Stack.Screen
      options={{
        title: "",
        headerRight: canDrop
          ? () => <HeaderButton icon={MapPinPlus} accessibilityLabel="Leave a Sticker Here" onPress={leave} />
          : undefined,
      }}
    />
  );

  /** Collects a friend's drop when close enough, and keeps it in "Found on the Map". */
  const collect = async (drop: DropInfo) => {
    setDropMenu(null);
    setCollecting(true);
    const position = await currentPosition().catch(() => null);
    if (!position) {
      setCollecting(false);
      showToast("Location Is Off", "Allow location access in Settings to collect stickers.");
      return;
    }
    const out = await withFeedback("Couldn’t Collect", async () => {
      const collected = await collectDrop(drop.id, position);
      await saveCollectedDrop(collected);
      return collected;
    });
    setCollecting(false);
    if (!out) return;
    Haptic.success();
    track("drop_collected");
    showToast("Sticker Found!", `Saved to “Found on the Map”, with credit to @${drop.author.handle}.`);
    await drops.reload();
  };

  const dropItems: MenuItem[] = dropMenu
    ? dropMenu.isMine
      ? [
          {
            key: "pick-up",
            label: "Pick Up",
            destructive: true,
            confirm: "Pick this sticker up? Friends who found it keep their copy.",
            onPress: () =>
              void withFeedback("Couldn’t Pick Up", () => pickUpDrop(dropMenu.id)).then(
                (out) => out !== undefined && void drops.reload(),
              ),
          },
        ]
      : dropMenu.collected
        ? [
            {
              key: "save",
              label: "Save Again",
              onPress: () =>
                void withFeedback("Couldn’t Save", () => saveCollectedDrop(dropMenu)).then(
                  (out) => out !== undefined && showToast("Saved", "It’s in “Found on the Map”."),
                ),
            },
          ]
        : [{ key: "collect", label: "Collect", icon: Gift, onPress: () => void collect(dropMenu) }]
    : [];

  if (!region) {
    return (
      <Screen bg="systemGroupedBackground">
        {header}
        <EmptyState
          icon={MapPin}
          title="No Places Yet"
          description={
            canDrop
              ? "Stickers made from photos with a location show up here, and so do stickers friends leave around."
              : "Stickers made from photos with a location show up here."
          }
          action={canDrop ? { label: "Leave a Sticker Here", onPress: leave } : undefined}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      {/* MapView's own onPress waits ~400 ms to rule out a double tap. Reading the touch here closes the
          sheet the moment a finger lifts; a pin's onPress then re-selects if that is what was tapped. */}
      <View
        style={{ flex: 1 }}
        onTouchStart={(event) => {
          const { pageX, pageY } = event.nativeEvent;
          touchStart.current = { x: pageX, y: pageY };
        }}
        onTouchEnd={(event) => {
          const { pageX, pageY } = event.nativeEvent;
          const moved = Math.hypot(
            pageX - touchStart.current.x,
            pageY - touchStart.current.y,
          );
          if (moved < TAP_SLOP && event.nativeEvent.touches.length === 0)
            setDismissing(true);
        }}
      >
        <MapView
          style={{ flex: 1 }}
          initialRegion={region}
          showsPointsOfInterests={false}
        >
          {spots.map((spot) => (
            <Marker
              key={spot.key}
              coordinate={spot}
              anchor={{ x: 0.3, y: 0.3 }}
              tracksViewChanges={tracking}
              onPress={(event) => {
                event.stopPropagation();
                setDismissing(false);
                setSelectedKey(spot.key);
              }}
            >
              <SpotMarker spot={spot} />
            </Marker>
          ))}
          {dropList.map((drop) => (
            <Marker
              key={`drop-${drop.id}`}
              coordinate={drop}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={tracking}
              accessibilityLabel={
                drop.isMine ? "A sticker you left" : `A sticker from @${drop.author.handle}${drop.collected ? ", found" : ""}`
              }
              onPress={(event) => {
                event.stopPropagation();
                if (collecting) return;
                Haptic.tap();
                setDropMenu(drop);
              }}
            >
              <DropMarker drop={drop} />
            </Marker>
          ))}
        </MapView>
      </View>

      {selected && (
        // Peeks above the tab bar with the first row; drag or tap it to open every sticker of the place.
        <Drawer
          key={selected.key}
          visible={!dismissing}
          onClosed={() => {
            setSelectedKey(undefined);
            setDismissing(false);
          }}
          side={TAB_BAR_SIDE_MARGIN}
          bottom={tabInset + 8}
          peekHeight={PEEK_HEIGHT}
          openHeight={Math.min(windowHeight * 0.6, OPEN_HEIGHT)}
          header={
            <Box row align="center" gap="sm" style={{ paddingHorizontal: 18 }}>
              <Icon icon={MapPin} size={16} color="secondaryLabel" />
              <Text
                variant="subheadline"
                weight="semibold"
                style={{ flex: 1 }}
                numberOfLines={1}
              >
                {shortPlace(
                  selected.stickers[0].placeName,
                  selected.stickers[0].locality,
                ) ?? "Saved place"}
              </Text>
              <Text variant="footnote" color="secondaryLabel">
                {selected.stickers.length}{" "}
                {selected.stickers.length === 1 ? "sticker" : "stickers"}
              </Text>
            </Box>
          }
        >
          <Box row style={{ flexWrap: "wrap" }}>
            {selected.stickers.map((sticker) => (
              <Pressable
                key={sticker.id}
                feedback="scale"
                accessibilityLabel={sticker.name}
                onPress={() =>
                  router.push({
                    pathname: "/(pages)/(packs)/sticker",
                    params: { stickerId: sticker.id },
                  })
                }
              >
                <Image
                  source={{ uri: getStickerUri(sticker.path) }}
                  contentFit="contain"
                  style={{ width: CELL, height: CELL, margin: 4 }}
                />
              </Pressable>
            ))}
          </Box>
        </Drawer>
      )}
      <Menu
        open={dropMenu !== null}
        title={
          dropMenu
            ? dropMenu.isMine
              ? "Your sticker"
              : `From @${dropMenu.author.handle}${dropMenu.collected ? " · Found" : ""}`
            : ""
        }
        items={dropItems}
        onClose={() => setDropMenu(null)}
      />
    </Screen>
  );
}
