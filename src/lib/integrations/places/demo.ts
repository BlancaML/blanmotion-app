// Demo place search: a small curated catalogue, so "Find a place" and the concierge's suggestions
// work with no API key.
//
// The restaurants here are real, well-known places, listed only by name, city, area and cuisine.
// We don't know how they take bookings, so they never get made-up time slots: the concierge shows a
// Google Maps link and the email / phone fallback instead. (The made-up demo restaurants with
// simulated availability live in your saved places, see scripts/seed.ts.)
// In Phase 2, Google Places replaces this list.

import type { PriceRange } from "../../data/types";
import { guessLocation } from "../../geo";
import type { PlacesProvider, PlaceSuggestion } from "./types";

// price: our rough guide to the price range ($ budget … $$ special occasion). Ratings and review
// counts come from Google Places in Phase 2; we don't make them up for real restaurants.
type Entry = Pick<PlaceSuggestion, "name" | "city" | "category" | "address"> & { description: string; price?: PriceRange };

const R = "restaurant" as const;

const CATALOGUE: Entry[] = [
  // Barcelona
  { name: "Koy Shunka", price: "$$$$", city: "Barcelona", category: R, address: "Barri Gòtic", description: "Japanese · omakase, sushi" },
  { name: "Robata", price: "$$$", city: "Barcelona", category: R, address: null, description: "Japanese · robata grill, sushi" },
  { name: "Monster Sushi", price: "$$", city: "Barcelona", category: R, address: null, description: "Japanese · sushi" },
  { name: "Carlota Akaneya", price: "$$$$", city: "Barcelona", category: R, address: "Eixample", description: "Japanese · wagyu grill" },
  { name: "Xemei", price: "$$$", city: "Barcelona", category: R, address: "Poble-sec", description: "Italian · Venetian cooking, pasta" },
  { name: "Bacaro", price: "$$", city: "Barcelona", category: R, address: "El Raval", description: "Italian · Venetian small plates" },
  { name: "El Xampanyet", price: "$", city: "Barcelona", category: R, address: "El Born", description: "Tapas · cava, anchovies" },
  { name: "Quimet & Quimet", price: "$", city: "Barcelona", category: R, address: "Poble-sec", description: "Tapas · montaditos, vermouth" },
  { name: "Bar Cañete", price: "$$$", city: "Barcelona", category: R, address: "El Raval", description: "Tapas · Spanish, Catalan" },
  { name: "Can Solé", price: "$$$", city: "Barcelona", category: R, address: "Barceloneta", description: "Seafood · paella, rice dishes" },
  { name: "La Mar Salada", price: "$$", city: "Barcelona", category: R, address: "Barceloneta", description: "Seafood · rice dishes, fish" },
  { name: "Teresa Carles", price: "$$", city: "Barcelona", category: R, address: null, description: "Vegetarian · plant-based" },
  { name: "Park Güell", city: "Barcelona", category: "sight", address: "Gràcia", description: "Gaudí park, views, architecture" },
  { name: "Museu Picasso", city: "Barcelona", category: "museum", address: "El Born", description: "Art museum, Picasso" },
  // Lisbon
  { name: "Cervejaria Ramiro", price: "$$", city: "Lisbon", category: R, address: "Intendente", description: "Seafood · prawns, shellfish" },
  { name: "Taberna da Rua das Flores", price: "$$", city: "Lisbon", category: R, address: "Chiado", description: "Portuguese · petiscos" },
  { name: "Oceanário de Lisboa", city: "Lisbon", category: "sight", address: "Parque das Nações", description: "Aquarium, family" },
  { name: "Time Out Market Lisboa", city: "Lisbon", category: "shop", address: "Cais do Sodré", description: "Food market, lunch" },
  // Madrid
  { name: "Casa Lucio", price: "$$$", city: "Madrid", category: R, address: "La Latina", description: "Spanish · huevos rotos, tapas" },
  { name: "Kabuki", price: "$$$$", city: "Madrid", category: R, address: null, description: "Japanese · sushi, Japanese-Spanish" },
  { name: "Museo del Prado", city: "Madrid", category: "museum", address: "Paseo del Prado", description: "Art museum, Velázquez, Goya" },
  // London
  { name: "Circolo Popolare", price: "$$", city: "London", category: R, address: "Fitzrovia", description: "Italian · pizza, pasta" },
  { name: "Dishoom", price: "$$", city: "London", category: R, address: null, description: "Indian · Bombay café, curry" },
  { name: "Koya", price: "$$", city: "London", category: R, address: "Soho", description: "Japanese · udon" },
  // Tokyo
  { name: "Gonpachi Nishi-Azabu", price: "$$", city: "Tokyo", category: R, address: "Nishi-Azabu", description: "Japanese · izakaya, yakitori" },
  { name: "Ichiran Shibuya", price: "$", city: "Tokyo", category: R, address: "Shibuya", description: "Japanese · ramen" },
  { name: "Senso-ji Temple", city: "Tokyo", category: "sight", address: "Asakusa", description: "Temple, history" },
  // New York
  { name: "Via Carota", price: "$$$", city: "New York", category: R, address: "West Village", description: "Italian · pasta, trattoria" },
  { name: "Carbone", price: "$$$$", city: "New York", category: R, address: "Greenwich Village", description: "Italian · Italian-American" },
  { name: "Sushi Nakazawa", price: "$$$$", city: "New York", category: R, address: "West Village", description: "Japanese · omakase, sushi" },
  { name: "Katz's Delicatessen", price: "$$", city: "New York", category: R, address: "Lower East Side", description: "Deli · pastrami sandwiches" },
  { name: "The High Line", city: "New York", category: "park", address: "Chelsea", description: "Park, walk, views" },
];

const normalise = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const toSuggestion = (e: Entry): PlaceSuggestion => {
  const location = guessLocation(e.city);
  return {
    name: e.name,
    region: location?.region ?? null,
    country: location?.country ?? null,
    city: e.city,
    category: e.category,
    description: e.description,
    address: e.address,
    publicRating: null, // we don't make up ratings for real places
    reviewCount: null,
    priceRange: e.price ?? null,
    mapsUrl: null,
    googlePlaceId: null,
    bookingPlatform: null, // not known: the concierge won't invent availability
    bookingUrl: null,
    phone: null,
    email: null,
  };
};

export class DemoPlacesProvider implements PlacesProvider {
  readonly id = "demo" as const;
  readonly label = "Curated picks";

  async search(query: string, opts: { city?: string } = {}): Promise<PlaceSuggestion[]> {
    const words = normalise(query).split(/\s+/).filter((w) => w.length > 1);
    const city = opts.city ? normalise(opts.city) : null;
    return CATALOGUE.filter((e) => !city || normalise(e.city) === city)
      .map((e) => {
        const haystack = normalise(`${e.name} ${e.city} ${e.category} ${e.description} ${e.address ?? ""}`);
        return { e, score: words.filter((w) => haystack.includes(w)).length };
      })
      .filter(({ score }) => words.length === 0 || score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map(({ e }) => toSuggestion(e));
  }
}
