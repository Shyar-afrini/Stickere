import { addDays, dayKey } from "./streak";

/** One idea a day for the Inspiration tab. Everyone gets the same prompt on the same day, so friends can compare. */
export type Prompt = { title: string; idea: string; emoji: string };

export const PROMPTS: Prompt[] = [
  { emoji: "🦸", title: "Pet Superhero", idea: "Your pet, cape and all, ready to save the day." },
  { emoji: "☕", title: "Morning Mood", idea: "How you really look before your first coffee." },
  { emoji: "🍕", title: "Favorite Food", idea: "The dish you’d eat every day if you could." },
  { emoji: "🙈", title: "Oops Moment", idea: "A face for when you sent the message to the wrong chat." },
  { emoji: "🎉", title: "Celebration", idea: "Something worth a party, big or tiny." },
  { emoji: "😴", title: "Nap Time", idea: "The perfect sticker for “going to sleep, bye”." },
  { emoji: "🌧️", title: "Weather Report", idea: "Today’s weather, as a mood." },
  { emoji: "🧳", title: "Trip Memory", idea: "A photo from a trip that still makes you smile." },
  { emoji: "👀", title: "Side Eye", idea: "The look you give when someone says something wild." },
  { emoji: "🫶", title: "Thank You", idea: "A thank-you sticker for your favorite person." },
  { emoji: "🏃", title: "On My Way", idea: "For when you’re “5 minutes away” (you’re not)." },
  { emoji: "🎂", title: "Birthday Wish", idea: "A sticker for the next birthday in your chats." },
  { emoji: "🤔", title: "Thinking Face", idea: "Your best “let me think about it” face." },
  { emoji: "🔥", title: "That’s Fire", idea: "For anything that’s really good." },
  { emoji: "😂", title: "Can’t Stop Laughing", idea: "Catch someone mid-laugh." },
  { emoji: "🍃", title: "Outside Today", idea: "Something you saw on a walk." },
  { emoji: "🐾", title: "Animal Friend", idea: "Any animal you met, wild or fluffy." },
  { emoji: "🎮", title: "Game Night", idea: "Your reaction when you win, or lose." },
  { emoji: "📚", title: "Study Mode", idea: "Head down, books out, do not disturb." },
  { emoji: "🙏", title: "Please", idea: "The begging face that always works." },
  { emoji: "👋", title: "Hello There", idea: "A wave to start every conversation." },
  { emoji: "🌙", title: "Good Night", idea: "Something cozy to end the day." },
  { emoji: "🏆", title: "Champion", idea: "Your proudest moment this month." },
  { emoji: "😤", title: "Not Impressed", idea: "The face for a bad joke." },
  { emoji: "🍰", title: "Sweet Tooth", idea: "A dessert you can’t say no to." },
  { emoji: "🎶", title: "Now Playing", idea: "Add a sound: hum the song stuck in your head." },
  { emoji: "🗣️", title: "Catchphrase", idea: "Record the thing your friend always says." },
  { emoji: "📸", title: "Throwback", idea: "An old photo that deserves a second life." },
  { emoji: "🤝", title: "Best Friends", idea: "You and a friend, together in one sticker." },
  { emoji: "🌟", title: "Main Character", idea: "Your most dramatic pose." },
];

/** Days since 1 Jan 2026 in local time, so the prompt changes at the phone's midnight. */
const dayNumber = (date: Date) => {
  const start = new Date(2026, 0, 1, 12);
  const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  return Math.round((noon.getTime() - start.getTime()) / 86_400_000);
};

/** The prompt for a day. Steps through the list in a shuffled order that repeats only after every prompt is used. */
export function promptFor(date: Date): Prompt {
  // 7 shares no factor with 30, so stepping by 7 visits every prompt once per cycle.
  const index = (((dayNumber(date) * 7) % PROMPTS.length) + PROMPTS.length) % PROMPTS.length;
  return PROMPTS[index];
}

/** The next few days' prompts, for a peek at what's coming. */
export const upcomingPrompts = (today: Date, count = 3) =>
  Array.from({ length: count }, (_, index) => {
    const date = addDays(today, index + 1);
    return { day: dayKey(date), date, prompt: promptFor(date) };
  });
