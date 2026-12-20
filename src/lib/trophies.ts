import {
  AudioLines,
  BookOpen,
  Film,
  Flame,
  Globe,
  Heart,
  Images,
  Layers,
  Moon,
  Share2,
  Sparkles,
  Trophy as TrophyIcon,
  Users,
  Wand2,
  type LucideIcon,
} from "lucide-react-native";

/** What trophies are counted from: real activity on this phone. */
export type TrophyStats = {
  stickers: number;
  packs: number;
  /** Distinct places stickers are tagged with. */
  places: number;
  stories: number;
  animated: number;
  sounds: number;
  /** Packs sent to WhatsApp or Telegram. */
  exports: number;
  /** Packs shared with friends in the app. */
  sharedPacks: number;
  /** Stickers saved or remixed from friends. */
  remixes: number;
  /** A sticker made between midnight and 5 AM. */
  nightOwl: boolean;
  bestStreak: number;
  /** Weekly challenges won among friends (as the server last said). */
  challengeWins: number;
  /** Friends who joined with this person's invite (as the server last said). */
  invitesJoined: number;
};

export type Trophy = {
  id: string;
  title: string;
  icon: LucideIcon;
  goal: number;
  /** What earns it, said when none is done yet. */
  hint: string;
  value: (stats: TrophyStats) => number;
};

export const TROPHIES: Trophy[] = [
  { id: "first", title: "First Sticker", icon: Sparkles, goal: 1, hint: "Make your first", value: (s) => s.stickers },
  { id: "collector", title: "Collector", icon: Layers, goal: 10, hint: "Make 10 stickers", value: (s) => s.stickers },
  { id: "voice", title: "Voice Over", icon: AudioLines, goal: 1, hint: "Add a sound", value: (s) => s.sounds },
  { id: "traveler", title: "Globe Trotter", icon: Globe, goal: 5, hint: "Stickers in 5 places", value: (s) => s.places },
  { id: "storyteller", title: "Storyteller", icon: BookOpen, goal: 5, hint: "Write 5 stories", value: (s) => s.stories },
  { id: "packs", title: "Pack Leader", icon: Images, goal: 3, hint: "Make 3 packs", value: (s) => s.packs },
  { id: "animator", title: "Animator", icon: Film, goal: 1, hint: "Make a GIF sticker", value: (s) => s.animated },
  { id: "sharer", title: "Show Off", icon: Share2, goal: 5, hint: "Send 5 packs to chats", value: (s) => s.exports },
  { id: "friends", title: "Pack Party", icon: Users, goal: 1, hint: "Share a pack with friends", value: (s) => s.sharedPacks },
  { id: "remixer", title: "Remixer", icon: Wand2, goal: 1, hint: "Remix a friend’s sticker", value: (s) => s.remixes },
  { id: "owl", title: "Night Owl", icon: Moon, goal: 1, hint: "Make one after midnight", value: (s) => (s.nightOwl ? 1 : 0) },
  { id: "streak", title: "On Fire", icon: Flame, goal: 7, hint: "7-day streak", value: (s) => s.bestStreak },
  { id: "winner", title: "Challenge Winner", icon: TrophyIcon, goal: 1, hint: "Win a weekly challenge", value: (s) => s.challengeWins },
  { id: "ambassador", title: "Ambassador", icon: Heart, goal: 3, hint: "Invite 3 friends", value: (s) => s.invitesJoined },
];

export type TrophyProgress = {
  id: string;
  title: string;
  icon: LucideIcon;
  earned: boolean;
  /** "Make 10 stickers", "3 of 10", or "Earned". */
  caption: string;
};

export function trophyProgress(stats: TrophyStats): TrophyProgress[] {
  return TROPHIES.map((trophy) => {
    const value = Math.max(0, trophy.value(stats));
    const earned = value >= trophy.goal;
    const caption = earned
      ? "Earned"
      : value === 0 || trophy.goal === 1
        ? trophy.hint
        : `${value} of ${trophy.goal}`;
    return { id: trophy.id, title: trophy.title, icon: trophy.icon, earned, caption };
  });
}
