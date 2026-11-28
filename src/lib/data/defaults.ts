// Starter content every new user gets: habits, weekly ideas and quotes.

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

const meals: Omit<NewRecommendation, "kind">[] = [
  { title: "Sheet-pan salmon & veggies", description: "One tray, 25 minutes: salmon, broccoli and sweet potato with lemon.", tag: "Quick" },
  { title: "Chickpea & spinach curry", description: "Creamy coconut curry that's even better as tomorrow's lunch.", tag: "Vegetarian" },
  { title: "Mediterranean quinoa bowl", description: "Quinoa, cucumber, tomato, olives, feta and a lemon-herb dressing.", tag: "Meal prep" },
  { title: "Homemade pizza night", description: "Store-bought dough, your favourite toppings, 12 minutes in a hot oven.", tag: "Fun" },
  { title: "Red lentil soup", description: "Lentils, carrot, cumin and a squeeze of lemon. Freezes well.", tag: "Budget" },
  { title: "Chicken fajitas", description: "Peppers, onions and spiced chicken with warm tortillas.", tag: "Family" },
  { title: "Shakshuka brunch", description: "Eggs poached in a spiced tomato and pepper sauce. Serve with bread.", tag: "Weekend" },
  { title: "Pesto pasta with peas", description: "Pasta, pesto, frozen peas and parmesan — dinner in 15 minutes.", tag: "Quick" },
];

const books: Omit<NewRecommendation, "kind">[] = [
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
];

const withKind = (kind: NewRecommendation["kind"], list: Omit<NewRecommendation, "kind">[]) =>
  // The first 3 of each kind start as "this week's picks".
  list.map((r, i) => ({ ...r, kind, shown: i < 3 }));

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
