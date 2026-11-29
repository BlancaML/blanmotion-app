// Starter content every new user gets: habits, weekly ideas and quotes.

import { RECIPES } from "../recipes";
import type { Mood, NewHabit, NewRecommendation } from "./types";

export const DEFAULT_HABITS: NewHabit[] = [
  { name: "Read", icon: "📚", target: "20 pages", points: 10, daysOfWeek: "0123456" },
  { name: "Workout", icon: "🏋️", target: "30 minutes", points: 15, daysOfWeek: "1356" },
  { name: "Walk", icon: "🚶", target: "8,000 steps", points: 10, daysOfWeek: "0123456" },
  { name: "Drink Water", icon: "💧", target: "8 glasses", points: 5, daysOfWeek: "0123456" },
  { name: "Meditation", icon: "🧘", target: "10 minutes", points: 10, daysOfWeek: "0123456" },
  { name: "Working Hours", icon: "💼", target: "Focused work block", points: 10, daysOfWeek: "12345" },
  { name: "Water Plants", icon: "🪴", target: "Balcony & living room", points: 5, daysOfWeek: "14" },
  { name: "Walk the Dog", icon: "🐕", target: "Morning & evening", points: 10, daysOfWeek: "0123456" },
];

// Meals come from the recipe catalogue, so every meal idea has a full recipe.
const meals: Omit<NewRecommendation, "kind">[] = RECIPES.map((r) => ({ title: r.title, description: r.description, tag: r.tag }));

const books: Omit<NewRecommendation, "kind">[] = [
  // "Title — Author": 📚 Add to Readings puts both in the Planner.
  { title: "Atomic Habits — James Clear", description: "Practical ideas for building small habits that add up.", tag: "Self-growth" },
  { title: "The Midnight Library — Matt Haig", description: "A gentle novel about regrets and the lives we could have lived.", tag: "Fiction" },
  { title: "Project Hail Mary — Andy Weir", description: "A funny, clever space adventure with a lot of heart.", tag: "Sci-fi" },
  { title: "Four Thousand Weeks — Oliver Burkeman", description: "A calm take on time management and what really matters.", tag: "Non-fiction" },
  { title: "Klara and the Sun — Kazuo Ishiguro", description: "A quiet, moving story told by an artificial friend.", tag: "Fiction" },
  { title: "Deep Work — Cal Newport", description: "Why focused, distraction-free work is so valuable — and how to do more of it.", tag: "Productivity" },
  { title: "The House in the Cerulean Sea — TJ Klune", description: "A cosy, warm-hearted fantasy. Perfect for a rainy weekend.", tag: "Feel-good" },
  { title: "Braiding Sweetgrass — Robin Wall Kimmerer", description: "Essays on nature, gratitude and our relationship with plants.", tag: "Nature" },
];

const places: Omit<NewRecommendation, "kind">[] = [
  { title: "Lisbon, Portugal", description: "Ride tram 28, watch the sunset from a miradouro, try pastéis de nata.", tag: "City break" },
  { title: "Local farmers' market", description: "Saturday morning stroll, seasonal fruit and a coffee to go.", tag: "Nearby" },
  { title: "Sunrise hike", description: "Pick a nearby trail, pack breakfast and start early.", tag: "Outdoors" },
  { title: "Porto, Portugal", description: "Riverside walks, tiled buildings and a port cellar tour.", tag: "City break" },
  { title: "Botanical garden", description: "A slow afternoon among greenhouses and quiet paths.", tag: "Nearby" },
  { title: "Edinburgh, Scotland", description: "Old Town wynds, Arthur's Seat and cosy bookshops.", tag: "Trip" },
  { title: "Coastal day trip", description: "Train to the nearest beach town, fish lunch, walk on the shore.", tag: "Day trip" },
  { title: "Kyoto, Japan", description: "Temples, bamboo groves and tiny tea houses. A bucket-list trip.", tag: "Dream trip" },
  // Outdoor & nature (they go to the Planner as 🥾 Outdoor & Nature) and cultural visits.
  { title: "Caminito del Rey — Málaga, Spain", description: "A spectacular boardwalk hike clinging to the walls of a gorge. Book tickets ahead.", tag: "Hike" },
  { title: "Route of the Cares — Picos de Europa, Spain", description: "A classic gorge trail carved into the mountains, with river views all the way.", tag: "Trail" },
  { title: "Montserrat ridge walk — Montserrat, Spain", description: "Jagged peaks, a mountain monastery and big views an hour from Barcelona.", tag: "Hike" },
  { title: "Cinque Terre coastal path — Cinque Terre, Italy", description: "Walk between five colourful cliffside villages above the sea.", tag: "Trail" },
  { title: "Plitvice Lakes boardwalks — Plitvice Lakes, Croatia", description: "Turquoise lakes and waterfalls linked by wooden walkways.", tag: "Nature" },
  { title: "Arthur's Seat — Edinburgh, Scotland", description: "An easy climb to an extinct volcano with views over the whole city.", tag: "Hike" },
  { title: "Alhambra — Granada, Spain", description: "Moorish palaces, courtyards and gardens. Book the Nasrid Palaces slot early.", tag: "Cultural" },
  { title: "Prado Museum — Madrid, Spain", description: "Velázquez, Goya and El Bosco. Free entry in the last two hours of the day.", tag: "Museum" },
  { title: "Sintra palaces & forest — Sintra, Portugal", description: "Fairytale palaces hidden in misty hills, a day trip from Lisbon.", tag: "Cultural" },
];

const withKind = (kind: NewRecommendation["kind"], list: Omit<NewRecommendation, "kind">[]) =>
  // The first 3 of each kind start as "this week's picks".
  list.map((r, i) => ({ ...r, kind, shown: i < 3 }));

/** Every starter idea (the first 3 of each kind are this week's picks). */
export const DEFAULT_RECOMMENDATIONS: NewRecommendation[] = [
  ...withKind("meal", meals),
  ...withKind("book", books),
  ...withKind("place", places),
];

// Public-domain / traditional quotes, tagged by mood.
export const DEFAULT_QUOTES: { text: string; author: string; mood: Mood }[] = [
  { text: "Nature does not hurry, yet everything is accomplished.", author: "Lao Tzu", mood: "calm" },
  { text: "Adopt the pace of nature: her secret is patience.", author: "Ralph Waldo Emerson", mood: "calm" },
  { text: "Rest is not idleness.", author: "John Lubbock", mood: "calm" },
  { text: "Go confidently in the direction of your dreams.", author: "Henry David Thoreau", mood: "energized" },
  { text: "Begin at once to live.", author: "Seneca", mood: "energized" },
  { text: "Well done is better than well said.", author: "Benjamin Franklin", mood: "energized" },
  { text: "The journey of a thousand miles begins with one step.", author: "Lao Tzu", mood: "focused" },
  { text: "It does not matter how slowly you go as long as you do not stop.", author: "Confucius", mood: "focused" },
  { text: "Concentrate every minute on doing what's in front of you.", author: "Marcus Aurelius", mood: "focused" },
  { text: "Be kind, for everyone you meet is fighting a hard battle.", author: "Ian Maclaren", mood: "gentle" },
  { text: "This too shall pass.", author: "Persian proverb", mood: "gentle" },
  { text: "Fall seven times, stand up eight.", author: "Japanese proverb", mood: "gentle" },
];
