// Curated real-world places used by `npm run places:seed` (scripts/seed-places.ts).
// Each row: name, city, country, category, your rating (4–5), price range, address, note.
// Map links are Google Maps searches for "name, address, city", so they always open the right spot.

import type { PlaceCategory, PriceRange } from "../../src/lib/data/types";

type Row = [name: string, city: string, country: string, category: PlaceCategory, rating: 4 | 5, price: PriceRange | null, address: string, note: string];

const ROWS: Row[] = [
  // ---------- Spain ----------
  ["Cal Pep", "Barcelona", "Spain", "restaurant", 5, "$$$", "Plaça de les Olles 8", "Counter-only tapas: ask for the trifásico and the clams. Queue before opening."],
  ["Bar Cañete", "Barcelona", "Spain", "restaurant", 5, "$$$", "Carrer de la Unió 17", "Classic tapas bar off the Rambla. Sit at the bar and watch the kitchen."],
  ["El Xampanyet", "Barcelona", "Spain", "bar", 4, "$", "Carrer de Montcada 22", "Tiny cava bar in El Born: house cava, anchovies and pan con tomate."],
  ["Paradiso", "Barcelona", "Spain", "bar", 5, "$$$", "Carrer de Rera Palau 4", "Cocktail speakeasy hidden behind a pastrami bar's fridge door."],
  ["Nomad Coffee Lab", "Barcelona", "Spain", "cafe", 5, "$", "Passatge de Sert 12", "Specialty coffee roasters; great flat white and filter."],
  ["Basílica de la Sagrada Família", "Barcelona", "Spain", "sight", 5, "$$", "Carrer de Mallorca 401", "Gaudí's masterpiece. Book a timed ticket online; morning light is best."],
  ["Museu Picasso", "Barcelona", "Spain", "museum", 4, "$$", "Carrer de Montcada 15–23", "Picasso's early work in medieval palaces. Free on Thursday evenings (book)."],
  ["Park Güell", "Barcelona", "Spain", "park", 4, "$", "Carrer d'Olot", "Gaudí's mosaic park with city views. Timed ticket for the monumental zone."],
  ["Platja de la Barceloneta", "Barcelona", "Spain", "beach", 4, null, "Passeig Marítim de la Barceloneta", "The city beach: lively, close to seafood chiringuitos."],
  ["Platja de la Mar Bella", "Barcelona", "Spain", "beach", 4, null, "Passeig Marítim de la Mar Bella", "Calmer beach further up the coast, with a sports area."],
  ["Mercat de la Boqueria", "Barcelona", "Spain", "shop", 4, "$$", "La Rambla 91", "Famous food market. Go early, eat at El Quim or Pinotxo's counters."],

  ["Bar El Estrecho", "Marbella", "Spain", "restaurant", 5, "$", "Calle San Lázaro 12", "Old-town tapas bar since 1954: fried fish and pinchitos."],
  ["Plaza de los Naranjos", "Marbella", "Spain", "sight", 4, null, "Plaza de los Naranjos", "Whitewashed square with orange trees at the heart of the Casco Antiguo."],
  ["Museo del Grabado Español Contemporáneo", "Marbella", "Spain", "museum", 4, "$", "Calle Hospital Bazán", "Spanish printmaking (Picasso, Miró, Tàpies) in a 16th-century hospital."],
  ["Parque de la Alameda", "Marbella", "Spain", "park", 4, null, "Avenida Ramón y Cajal", "Shady park with tiled benches between the old town and the sea."],
  ["Playa de la Fontanilla", "Marbella", "Spain", "beach", 4, null, "Paseo Marítimo, Playa de la Fontanilla", "Central beach with beach clubs and an easy promenade walk."],
  ["Playa de Cabopino", "Marbella", "Spain", "beach", 5, null, "Urbanización Cabopino", "Dunes and a little marina, east of town. Quieter and wilder."],

  ["Catedral de León", "León", "Spain", "sight", 5, "$", "Plaza de Regla", "Gothic cathedral with some of Europe's finest stained glass."],
  ["Real Colegiata de San Isidoro", "León", "Spain", "museum", 5, "$", "Plaza de San Isidoro 4", "Romanesque frescoes known as the 'Sistine Chapel of Romanesque art'."],
  ["MUSAC", "León", "Spain", "museum", 4, "$", "Avenida de los Reyes Leoneses 24", "Contemporary art museum with a colourful glass façade."],
  ["Casa Botines", "León", "Spain", "museum", 4, "$", "Plaza de San Marcelo 5", "Gaudí's neo-Gothic building, now a museum with his original plans."],
  ["Barrio Húmedo", "León", "Spain", "restaurant", 4, "$", "Plaza de San Martín", "Tapas quarter: in León a free tapa comes with every drink."],

  ["Catedral de Santa María", "Vitoria-Gasteiz", "Spain", "sight", 5, "$", "Cantón de Santa María", "'Open for works' cathedral: hard-hat tours through the restoration."],
  ["Plaza de la Virgen Blanca", "Vitoria-Gasteiz", "Spain", "sight", 4, null, "Plaza de la Virgen Blanca", "Main square with glassed balconies at the foot of the old town."],
  ["Artium Museoa", "Vitoria-Gasteiz", "Spain", "museum", 4, "$", "Calle Francia 24", "Basque Museum of Contemporary Art."],
  ["BIBAT", "Vitoria-Gasteiz", "Spain", "museum", 4, "$", "Calle Cuchillería 54", "Archaeology museum plus the Fournier playing-card museum."],
  ["Parque de la Florida", "Vitoria-Gasteiz", "Spain", "park", 4, null, "Parque de la Florida", "Romantic 19th-century garden in the city centre."],
  ["Sagartoki", "Vitoria-Gasteiz", "Spain", "restaurant", 5, "$$", "Calle del Prado 18", "Award-winning pintxos: try the fried egg 'huevo frito' pintxo."],
  ["Toloño", "Vitoria-Gasteiz", "Spain", "bar", 4, "$$", "Cuesta de San Francisco 3", "Classic pintxo bar with creative bites and local Rioja Alavesa wine."],

  // ---------- United Kingdom ----------
  ["Dishoom Covent Garden", "London", "United Kingdom", "restaurant", 5, "$$", "12 Upper St Martin's Lane, WC2H 9FB", "Bombay café: bacon naan roll for breakfast, black daal at dinner."],
  ["St. JOHN", "London", "United Kingdom", "restaurant", 5, "$$$", "26 St John Street, EC1M 4AY", "Nose-to-tail British cooking; bone marrow and parsley salad."],
  ["Monmouth Coffee", "London", "United Kingdom", "cafe", 5, "$", "27 Monmouth Street, WC2H 9EU", "Pioneering roaster; tiny Covent Garden shop with filter by the cup."],
  ["Prufrock Coffee", "London", "United Kingdom", "cafe", 4, "$", "23–25 Leather Lane, EC1N 7TE", "Specialty coffee bar near Leather Lane market."],
  ["The Churchill Arms", "London", "United Kingdom", "bar", 4, "$$", "119 Kensington Church Street, W8 7LN", "Flower-covered Victorian pub with Thai food out the back."],
  ["British Museum", "London", "United Kingdom", "museum", 5, null, "Great Russell Street, WC1B 3DG", "Free. Rosetta Stone, Parthenon sculptures, Egyptian galleries."],
  ["Victoria and Albert Museum", "London", "United Kingdom", "museum", 5, null, "Cromwell Road, SW7 2RL", "Free. Design and decorative arts; lovely garden café."],
  ["Tate Modern", "London", "United Kingdom", "museum", 4, null, "Bankside, SE1 9TG", "Free modern art in a former power station; view from level 10."],
  ["Tower of London", "London", "United Kingdom", "sight", 5, "$$$", "Tower Hill, EC3N 4AB", "Crown Jewels and Beefeater tours. Go at opening time."],
  ["Hyde Park", "London", "United Kingdom", "park", 4, null, "Hyde Park, W2 2UH", "Royal park: the Serpentine, Speakers' Corner, summer concerts."],
  ["Hampstead Heath", "London", "United Kingdom", "park", 5, null, "Hampstead Heath, NW3", "Wild heath with ponds and the Parliament Hill view."],
  ["Borough Market", "London", "United Kingdom", "shop", 5, "$$", "8 Southwark Street, SE1 1TL", "London's food market. Weekday lunch is calmer than Saturday."],

  // ---------- Estonia ----------
  ["Raekoja plats (Town Hall Square)", "Tallinn", "Estonia", "sight", 5, null, "Raekoja plats", "Medieval square with Europe's oldest surviving Gothic town hall."],
  ["Alexander Nevsky Cathedral", "Tallinn", "Estonia", "sight", 4, null, "Lossi plats 10", "Onion-domed Orthodox cathedral on Toompea hill."],
  ["Kohtuotsa Viewing Platform", "Tallinn", "Estonia", "sight", 5, null, "Kohtu 12", "The classic rooftop view over the old town."],
  ["Kumu Art Museum", "Tallinn", "Estonia", "museum", 4, "$", "A. Weizenbergi 34", "Estonian art from the 18th century to today, at the edge of Kadriorg."],
  ["Kadriorg Park", "Tallinn", "Estonia", "park", 5, null, "A. Weizenbergi", "Baroque palace park built for Catherine I, with a Japanese garden."],
  ["Rataskaevu 16", "Tallinn", "Estonia", "restaurant", 5, "$$", "Rataskaevu 16", "Cosy old-town favourite: elk roast and warm chocolate cake. Book."],
  ["Olde Hansa", "Tallinn", "Estonia", "restaurant", 4, "$$", "Vana turg 1", "Medieval-themed feast by candlelight; touristy but fun."],
  ["Café Maiasmokk", "Tallinn", "Estonia", "cafe", 4, "$", "Pikk 16", "Tallinn's oldest café (1864) with a marzipan room."],

  // ---------- Finland ----------
  ["Café Regatta", "Helsinki", "Finland", "cafe", 5, "$", "Merikannontie 8", "Little red seaside hut: cinnamon buns and a bonfire for sausages."],
  ["Café Ekberg", "Helsinki", "Finland", "cafe", 4, "$", "Bulevardi 9", "Finland's oldest bakery café (1852); breakfast buffet."],
  ["Savoy", "Helsinki", "Finland", "restaurant", 5, "$$$$", "Eteläesplanadi 14", "Alvar Aalto-designed dining room with a terrace over the Esplanadi."],
  ["Ateneum", "Helsinki", "Finland", "museum", 5, "$$", "Kaivokatu 2", "Finnish National Gallery: Gallen-Kallela, Schjerfbeck, Edelfelt."],
  ["Kiasma", "Helsinki", "Finland", "museum", 4, "$$", "Mannerheiminaukio 2", "Museum of contemporary art in a curving Steven Holl building."],
  ["Helsinki Cathedral", "Helsinki", "Finland", "sight", 4, null, "Unioninkatu 29", "White neoclassical landmark above Senate Square."],
  ["Temppeliaukio Church", "Helsinki", "Finland", "sight", 5, "$", "Lutherinkatu 3", "'Rock Church' carved into bedrock; great acoustics."],
  ["Suomenlinna", "Helsinki", "Finland", "sight", 5, "$", "Suomenlinna", "UNESCO sea fortress, 15 minutes by HSL ferry from Market Square."],
  ["Kaivopuisto", "Helsinki", "Finland", "park", 4, null, "Kaivopuisto", "Seaside park for picnics and sunset walks."],
  ["Old Market Hall (Vanha kauppahalli)", "Helsinki", "Finland", "shop", 4, "$$", "Eteläranta 1", "1889 market hall: salmon soup, rye bread and reindeer."],

  // ---------- Poland ----------
  ["Wawel Royal Castle", "Kraków", "Poland", "sight", 5, "$$", "Wawel 5", "Castle and cathedral on the hill. Buy State Rooms tickets early."],
  ["St. Mary's Basilica", "Kraków", "Poland", "sight", 5, "$", "Plac Mariacki 5", "Veit Stoss altarpiece; hear the hejnał trumpet call on the hour."],
  ["Sukiennice (Cloth Hall)", "Kraków", "Poland", "shop", 4, "$", "Rynek Główny 1–3", "Renaissance market hall for amber and crafts; gallery upstairs."],
  ["Oskar Schindler's Enamel Factory", "Kraków", "Poland", "museum", 5, "$", "ul. Lipowa 4", "Moving museum of Kraków under occupation, 1939–45. Book ahead."],
  ["MOCAK", "Kraków", "Poland", "museum", 4, "$", "ul. Lipowa 4", "Museum of Contemporary Art next to Schindler's Factory."],
  ["Starka", "Kraków", "Poland", "restaurant", 5, "$$", "ul. Józefa 14", "Kazimierz restaurant: pierogi, duck and house-infused vodkas."],
  ["Pod Wawelem", "Kraków", "Poland", "restaurant", 4, "$", "ul. św. Gertrudy 26–29", "Huge portions of Polish classics and beer in tankards."],
  ["Charlotte", "Kraków", "Poland", "cafe", 4, "$", "plac Szczepański 2", "French-style bakery café for breakfast on the square."],
  ["Massolit Books & Café", "Kraków", "Poland", "cafe", 5, "$", "ul. Felicjanek 4", "English-language bookshop with a café in its back rooms."],
  ["Planty Park", "Kraków", "Poland", "park", 4, null, "Planty", "Green ring around the Old Town where the walls once stood."],

  // ---------- Georgia ----------
  ["Hatsvali Ski Resort", "Mestia", "Georgia", "ski_resort", 4, "$", "Hatsvali, Mestia", "Small resort above Mestia with Ushba views; good for beginners."],
  ["Tetnuldi Ski Resort", "Mestia", "Georgia", "ski_resort", 5, "$", "Tetnuldi, Mestia", "Long runs (up to ~9 km) under Tetnuldi peak; quiet slopes."],
  ["Cafe Laila", "Mestia", "Georgia", "restaurant", 5, "$", "Seti Square, Mestia", "Svan dishes: kubdari (meat pie), tashmijabi and live folk music."],
  ["Svaneti Museum of History and Ethnography", "Mestia", "Georgia", "museum", 5, "$", "Ivane Margiani Street 7, Mestia", "Medieval icons and manuscripts from Svaneti's churches."],
  ["Svan Towers of Mestia", "Mestia", "Georgia", "sight", 5, null, "Lanchvali, Mestia", "UNESCO-listed medieval defensive towers. Margiani House has one to climb."],

  // ---------- Germany ----------
  ["Neues Museum", "Berlin", "Germany", "museum", 5, "$$", "Bodestraße 1–3", "Bust of Nefertiti in David Chipperfield's restored building."],
  ["Jewish Museum Berlin", "Berlin", "Germany", "museum", 5, null, "Lindenstraße 9–14", "Free core exhibition in Daniel Libeskind's zigzag building."],
  ["Brandenburg Gate", "Berlin", "Germany", "sight", 4, null, "Pariser Platz", "Berlin's symbol; come at night when it's lit and quiet."],
  ["East Side Gallery", "Berlin", "Germany", "sight", 4, null, "Mühlenstraße", "1.3 km of the Wall covered in murals along the Spree."],
  ["Tiergarten", "Berlin", "Germany", "park", 4, null, "Straße des 17. Juni", "Huge central park; beer garden at Café am Neuen See."],
  ["Tempelhofer Feld", "Berlin", "Germany", "park", 5, null, "Tempelhofer Damm", "Old airport runways turned park: cycle, skate, picnic."],
  ["The Barn", "Berlin", "Germany", "cafe", 5, "$", "Auguststraße 58", "Specialty coffee roaster in Mitte."],
  ["Five Elephant", "Berlin", "Germany", "cafe", 5, "$", "Reichenberger Straße 101", "Kreuzberg café famous for its cheesecake."],
  ["Mustafa's Gemüse Kebap", "Berlin", "Germany", "restaurant", 4, "$", "Mehringdamm 32", "Legendary vegetable kebab stand; expect a queue."],
  ["Buck and Breck", "Berlin", "Germany", "bar", 5, "$$$", "Brunnenstraße 177", "Tiny ring-the-bell cocktail bar around one table."],
  ["Klunkerkranich", "Berlin", "Germany", "bar", 4, "$", "Karl-Marx-Straße 66", "Rooftop bar on a Neukölln car park; sunset DJ sets."],

  // ---------- Portugal ----------
  ["Cervejaria Ramiro", "Lisbon", "Portugal", "restaurant", 5, "$$$", "Avenida Almirante Reis 1", "Seafood hall: garlic prawns, clams, then a steak sandwich for dessert."],
  ["Taberna da Rua das Flores", "Lisbon", "Portugal", "restaurant", 5, "$$", "Rua das Flores 103", "Small tavern with a chalkboard menu of Portuguese petiscos. No bookings at dinner."],
  ["Pastéis de Belém", "Lisbon", "Portugal", "cafe", 5, "$", "Rua de Belém 84–92", "The original pastel de nata since 1837; sit inside to skip the takeaway queue."],
  ["Manteigaria", "Lisbon", "Portugal", "cafe", 5, "$", "Rua do Loreto 2", "Pastéis de nata straight from the oven, near Chiado."],
  ["Torre de Belém", "Lisbon", "Portugal", "sight", 4, "$", "Avenida Brasília", "16th-century riverside tower, UNESCO-listed."],
  ["Mosteiro dos Jerónimos", "Lisbon", "Portugal", "sight", 5, "$$", "Praça do Império", "Manueline monastery with a spectacular cloister."],
  ["Miradouro da Senhora do Monte", "Lisbon", "Portugal", "sight", 5, null, "Largo Monte", "Highest viewpoint in the city; best at sunset."],
  ["Praia de Carcavelos", "Lisbon", "Portugal", "beach", 4, null, "Avenida Marginal, Carcavelos", "Big sandy surf beach, 25 minutes by train from Cais do Sodré."],
  ["Praia do Guincho", "Lisbon", "Portugal", "beach", 5, null, "Estrada do Guincho, Cascais", "Wild windy Atlantic beach near Cascais, loved by kitesurfers."],

  // ---------- India ----------
  ["Karim's", "Delhi", "India", "restaurant", 5, "$", "Gali Kababian, near Jama Masjid", "Mughlai cooking since 1913: mutton korma and seekh kebabs."],
  ["Indian Accent", "Delhi", "India", "restaurant", 5, "$$$$", "The Lodhi, Lodhi Road", "Modern Indian tasting menu; book well ahead."],
  ["Bukhara", "Delhi", "India", "restaurant", 5, "$$$$", "ITC Maurya, Sardar Patel Marg", "Tandoor classics and the famous dal Bukhara, eaten by hand."],
  ["Indian Coffee House", "Delhi", "India", "cafe", 4, "$", "Mohan Singh Place, Connaught Place", "Rooftop cooperative café, unchanged for decades; dosa and filter coffee."],
  ["Humayun's Tomb", "Delhi", "India", "sight", 5, "$", "Mathura Road, Nizamuddin", "Mughal garden tomb that inspired the Taj Mahal."],
  ["Qutub Minar", "Delhi", "India", "sight", 5, "$", "Mehrauli", "73 m victory tower from 1193, with an iron pillar that doesn't rust."],
  ["Red Fort", "Delhi", "India", "sight", 4, "$", "Netaji Subhash Marg, Chandni Chowk", "Mughal palace-fortress; combine with Old Delhi street food."],
  ["National Museum", "Delhi", "India", "museum", 4, "$", "Janpath", "5,000 years of Indian art, from Harappan seals to miniatures."],
  ["Lodhi Garden", "Delhi", "India", "park", 5, null, "Lodhi Road", "Park with 15th-century tombs; morning walks with locals."],
  ["Dilli Haat INA", "Delhi", "India", "shop", 4, "$", "Sri Aurobindo Marg, INA", "Open-air crafts market with food stalls from every state."],
  ["Khan Market", "Delhi", "India", "shop", 4, "$$", "Khan Market", "Bookshops, boutiques and cafés in a compact market."],

  ["Amber Fort", "Jaipur", "India", "sight", 5, "$", "Devisinghpura, Amer", "Hilltop fort with the mirrored Sheesh Mahal. Arrive at opening."],
  ["Hawa Mahal", "Jaipur", "India", "sight", 4, "$", "Hawa Mahal Road, Badi Choupad", "'Palace of Winds': best viewed from a café terrace opposite."],
  ["City Palace", "Jaipur", "India", "museum", 5, "$$", "Tulsi Marg, Gangori Bazaar", "Royal residence and museum; the Peacock Gate in Pritam Niwas Chowk."],
  ["Jantar Mantar", "Jaipur", "India", "sight", 4, "$", "Gangori Bazaar", "18th-century astronomical instruments, including a giant sundial."],
  ["Albert Hall Museum", "Jaipur", "India", "museum", 4, "$", "Museum Road, Ram Niwas Garden", "Indo-Saracenic building with an Egyptian mummy; lit up at night."],
  ["Laxmi Mishthan Bhandar (LMB)", "Jaipur", "India", "restaurant", 4, "$", "Johari Bazaar", "Vegetarian Rajasthani thali and sweets since 1954."],
  ["Suvarna Mahal", "Jaipur", "India", "restaurant", 5, "$$$$", "Rambagh Palace, Bhawani Singh Road", "Royal dining room in the Rambagh Palace; laal maas."],
  ["Tapri Central", "Jaipur", "India", "cafe", 4, "$", "Prithviraj Road, C-Scheme", "Chai café with a terrace over Central Park."],
  ["Johari Bazaar", "Jaipur", "India", "shop", 4, "$$", "Johari Bazaar", "Jewellery and textiles in the pink old city."],

  // ---------- United States ----------
  ["Katz's Delicatessen", "New York", "United States", "restaurant", 5, "$$", "205 E Houston St, NY 10002", "Pastrami on rye since 1888. Keep your ticket!"],
  ["Joe's Pizza", "New York", "United States", "restaurant", 4, "$", "7 Carmine St, NY 10014", "The classic Greenwich Village slice."],
  ["Le Bernardin", "New York", "United States", "restaurant", 5, "$$$$", "155 W 51st St, NY 10019", "Eric Ripert's seafood temple; lounge menu is easier to book."],
  ["Russ & Daughters Cafe", "New York", "United States", "cafe", 5, "$$", "127 Orchard St, NY 10002", "Bagels, lox and egg creams at a sit-down counter."],
  ["Daily Provisions", "New York", "United States", "cafe", 4, "$", "103 E 19th St, NY 10003", "Crullers and breakfast sandwiches near Union Square."],
  ["The Dead Rabbit", "New York", "United States", "bar", 5, "$$", "30 Water St, NY 10004", "Irish pub downstairs, award-winning cocktails upstairs."],
  ["The Metropolitan Museum of Art", "New York", "United States", "museum", 5, "$$$", "1000 5th Ave, NY 10028", "Pick two wings; the Temple of Dendur and the roof garden in summer."],
  ["MoMA", "New York", "United States", "museum", 5, "$$$", "11 W 53rd St, NY 10019", "Van Gogh's Starry Night and the sculpture garden."],
  ["Central Park", "New York", "United States", "park", 5, null, "Central Park, NY", "Bethesda Terrace, the Ramble and a rowboat on the Lake."],
  ["The High Line", "New York", "United States", "park", 4, null, "Gansevoort St to 34th St, NY", "Elevated park on an old rail line; walk south to north."],
  ["Brooklyn Bridge", "New York", "United States", "sight", 5, null, "Brooklyn Bridge, NY 10038", "Walk from Brooklyn towards Manhattan for the skyline."],
  ["Statue of Liberty", "New York", "United States", "sight", 4, "$$", "Liberty Island, NY 10004", "Book crown or pedestal tickets ahead; the free Staten Island Ferry also passes it."],
  ["Chelsea Market", "New York", "United States", "shop", 4, "$$", "75 9th Ave, NY 10011", "Indoor food hall in the old Nabisco factory, by the High Line."],

  // ---------- Canada ----------
  ["Banff Sunshine Village", "Banff", "Canada", "ski_resort", 5, "$$$", "1 Sunshine Access Road, Banff National Park", "Lots of natural snow and a long season; Delirium Dive for experts."],
  ["Lake Louise Ski Resort", "Banff", "Canada", "ski_resort", 5, "$$$", "1 Whitehorn Road, Lake Louise", "Huge terrain with views across to the lake and Victoria Glacier."],
  ["Whistler Blackcomb", "Whistler", "Canada", "ski_resort", 5, "$$$$", "4545 Blackcomb Way, Whistler", "North America's largest ski area; ride the Peak 2 Peak gondola."],
  ["Schwartz's Deli", "Montreal", "Canada", "restaurant", 5, "$", "3895 Boulevard Saint-Laurent", "Montreal smoked meat since 1928: medium-fat on rye."],
  ["St-Viateur Bagel", "Montreal", "Canada", "cafe", 5, "$", "263 Rue Saint-Viateur Ouest", "Wood-fired sesame bagels, open 24 hours."],
  ["Olive et Gourmando", "Montreal", "Canada", "cafe", 5, "$$", "351 Rue Saint-Paul Ouest", "Old Montreal bakery café; famous for its sandwiches and brioche."],
  ["Mount Royal Park", "Montreal", "Canada", "park", 5, null, "1260 Chemin Remembrance", "Olmsted-designed park; Kondiaronk lookout over downtown."],
  ["Notre-Dame Basilica", "Montreal", "Canada", "sight", 5, "$", "110 Rue Notre-Dame Ouest", "Deep-blue gilded Gothic Revival interior."],
  ["Jean-Talon Market", "Montreal", "Canada", "shop", 4, "$", "7070 Avenue Henri-Julien", "Open-air farmers' market in Little Italy."],

  // ---------- Morocco ----------
  ["Jemaa el-Fnaa", "Marrakech", "Morocco", "sight", 5, null, "Jemaa el-Fnaa, Medina", "Main square: juice stalls by day, food stalls and storytellers at night."],
  ["Bahia Palace", "Marrakech", "Morocco", "sight", 5, "$", "Rue Riad Zitoun el Jdid", "19th-century palace with painted cedar ceilings and courtyards."],
  ["Ben Youssef Madrasa", "Marrakech", "Morocco", "sight", 5, "$", "Rue Assouel, Medina", "Former Koranic school with stunning zellige tiles and stucco."],
  ["Musée Yves Saint Laurent", "Marrakech", "Morocco", "museum", 4, "$$", "Rue Yves Saint Laurent", "Fashion museum next to the Majorelle Garden; combined ticket."],
  ["Jardin Majorelle", "Marrakech", "Morocco", "park", 5, "$$", "Rue Yves Saint Laurent", "Cobalt-blue villa and cactus garden. Book a time slot."],
  ["Le Jardin Secret", "Marrakech", "Morocco", "park", 4, "$", "121 Rue Mouassine", "Restored Islamic garden in the medina with a tower view."],
  ["Café des Épices", "Marrakech", "Morocco", "cafe", 4, "$", "75 Rahba Lakdima", "Rooftop café over the spice square; mint tea and juices."],
  ["Nomad", "Marrakech", "Morocco", "restaurant", 5, "$$", "1 Derb Aarjan, Rahba Lakdima", "Modern Moroccan dishes on a rooftop terrace."],
  ["Al Fassia", "Marrakech", "Morocco", "restaurant", 5, "$$$", "55 Boulevard Zerktouni, Guéliz", "Women-run restaurant for classic Moroccan; order the lamb shoulder ahead."],
  ["Souk Semmarine", "Marrakech", "Morocco", "shop", 4, "$$", "Souk Semmarine, Medina", "Main souk street leading off Jemaa el-Fnaa; leather, lamps, textiles."],
];

export type SeedPlace = {
  name: string;
  city: string;
  country: string;
  category: PlaceCategory;
  rating: number;
  priceRange: PriceRange | null;
  notes: string;
  mapsUrl: string;
};

export const GLOBAL_PLACES: SeedPlace[] = ROWS.map(([name, city, country, category, rating, priceRange, address, note]) => ({
  name,
  city,
  country,
  category,
  rating,
  priceRange,
  notes: `${note} · ${address}`,
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${address}, ${city}, ${country}`)}`,
}));
