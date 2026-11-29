// The peoples of the Realm of Myr a hero can come from. The player picks one beside their species, and the GM writes
// the hero's name, home and story in its sound. Flavor only: a people changes no rule. The Realm of Myr is our own
// world (the owner's word, 2026-11-12): use its names, never Mystara's.

export type People = {
  id: string
  /** As the player sees it: "Valkaran". */
  name: string
  /** The species that may come from it, by name as the rules give them: "Half-Elf". */
  species: string[]
  /** One sentence for the player, under the choice. */
  summary: string
  /** What the GM knows of them, for the prompt. */
  lore: string
  /** How their names sound, with examples to follow for sound only. */
  names: string
  /** Where one of them may have grown up. One is chosen for each generated hero. */
  homes: string[]
}

export const PEOPLES: People[] = [
  {
    id: "valkaran",
    name: "Valkaran",
    species: ["Human", "Half-Elf", "Half-Orc"],
    summary: "The old folk of the March, who kept its forests and river towns long before the Empire came.",
    lore: "The Valkarans are the native people of the March of Davos, heirs of the old Valkaran Kingdom and its ruined city of Verodyn. They keep the Church of Valkara and its three Immortals, Thalor, Thyra and Dmitriev, the old songs and the old feuds, and many resent the Asterian settlers who took their lands. The Valtor clan of Kordavos keeps their ways.",
    names:
      "Eastern European in sound, such as Bogdan, Miroslav, Katarina, Radovan, Yelena, Stefan or Anya, with family names such as Dragomir, Lesnikov, Stavrich or Korvanescu. Their villages are named in the same sound.",
    homes: ["a river village on the Mordava", "a walled market town", "a hill farm", "a forest hamlet", "a mining camp", "a monastery of the Church of Valkara", "an old quarter of Kordavos", "a ferry crossing"],
  },
  {
    id: "asterian",
    name: "Asterian",
    species: ["Human", "Half-Elf", "Half-Orc"],
    summary: "People of the Empire that rules the March: colonists, soldiers, officials and merchants.",
    lore: "The Asterians are the people of the Asterian Empire, the great power to the east, ruled by Emperor Cassian IV and the Senate of its great houses from the capital of Asteris, a city of intrigue and arena games. Their faith is the Imperial Church, which honors Solaren the Lawgiver, Merova the Victorious and Corvanus the Merchant Prince. They are proud of their cities, law, legions, ships and learning, and many came to the March for land, office or trade. The Blackthorn clan of Kordavos took up their ways and grew rich.",
    names: "Latin or Greek in sound, such as Lucian, Livia, Theron, Aurelia, Darius or Octavian, with family names such as Varennus, Calvo or Maxentes.",
    homes: ["a legion fort", "a city of the Empire in the east", "a merchant house in Kordavos", "an estate granted to a veteran", "a port town on the Jade Sea", "a colonists' farm in the March", "an imperial academy", "a governor's household"],
  },
  {
    id: "lindrathil",
    name: "Lindrathil",
    species: ["Elf", "Half-Elf"],
    summary: "A reclusive elven people of the Valkarr Forest, guardians of its ancient groves.",
    lore: "The Lindrathil are a reclusive elven people of the Valkarr Forest, living in small, hidden clan settlements such as Faelendar, Eldoria, Sylvandor and Aerion. They guard the forest's ancient groves and the ruins of the old Valkaran kingdom, sing the Song of the Eldertree, and mostly shun outsiders, though Faelendar trades silk and wine with Kordavos aboard its ship, the Star of Faelendar.",
    names: "flowing and elvish, such as Ilsavar, Caelith, Nimrael, Sorwen or Lithiel, with house names drawn from trees, stars and song.",
    homes: ["the clan settlement of Faelendar", "the hidden village of Eldoria", "Sylvandor, high in the branches", "Aerion, beside a sacred grove", "a watch-post on the forest's edge"],
  },
  {
    id: "evervale",
    name: "Evervale",
    species: ["Elf", "Half-Elf"],
    summary: "Elves of the far elven realms of Evervale, scholars, mages and wanderers.",
    lore: "Evervale is the old elven realm far from the March: shining forest cities, ancient libraries and courts that measure time in centuries. Its elves travel as scholars, envoys, mages and wanderers, and look on the Lindrathil as rustic cousins and on Asterians as hurried children.",
    names: "elvish and lilting, such as Sylvaine, Corrin, Thessaly, Ithrel or Maelis, with long house names they rarely give in full.",
    homes: ["a forest city of Evervale", "an elven library tower", "an envoy's house in an Asterian city", "a wandering company of elven players", "a court of Evervale"],
  },
  {
    id: "hammerdeep",
    name: "Hammerdeep",
    species: ["Dwarf"],
    summary: "Dwarves of the mountain kingdom of Hammerdeep, famed for its craft and rigid traditions.",
    lore: "Hammerdeep is a dwarven kingdom carved into the Ironclad Mountains around its Great Forge, renowned for its smiths, its stone and its rigid laws of clan and craft. Its traders bring blades and silverwork to Kordavos, and those who leave the kingdom often left a quarrel behind.",
    names: "hard and short in sound, such as Dvorin, Hildra, Torvek, Grunda, Bralin or Kazmir, with clan names of stone, metal or deeds.",
    homes: ["a great forge-hall", "a deep mine", "a clan's stone halls", "a mountain gate-fort", "a trading post on the road south"],
  },
  {
    id: "kaldrun",
    name: "Kaldrun Hills",
    species: ["Dwarf", "Gnome"],
    summary: "Hill clans who mine and quarry the March’s borders and sell their stone to Kordavos.",
    lore: "The Kaldrun Hills, between the March and the Ironclad Mountains, hold small, independent clans of dwarves and gnomes who mine, quarry and herd goats. They owe Hammerdeep nothing, and sell their stone and silver to Kordavos, often to the Asterians.",
    names: "earthy and blunt in sound, such as Orsha, Haldor, Dovrin, Kesta, Brannoc or Ulla, with clan names of their hills, quarries and mines.",
    homes: ["a quarry clan's steading", "a silver mine", "a hillside burrow", "a goat-herding croft", "a smithy at a mountain pass"],
  },
  {
    id: "willowdale",
    name: "Willowdale Smallfolk",
    species: ["Halfling"],
    summary: "The Smallfolk of Willowdale Dell, a green and quiet homeland of burrows, farms and orchards.",
    lore: "Willowdale Dell is the homeland of the Smallfolk, as halflings call themselves: rolling hills, orchards, burrows and holts with round painted doors, ruled loosely by a Council of Elders. They are wary of Bigfolk and their ways. Life there is good and slow, and those who leave it usually want something it lacks.",
    names: "homely and round in sound, such as Tamsin, Odo, Merriwen, Bilbet, Hobb or Clover, with family names of fields, hedges and trades.",
    homes: ["a burrow in the Dell", "a family holt", "a mill on a Willowdale stream", "an orchard farm", "an inn on the road to the March"],
  },
  {
    id: "bargefolk",
    name: "Mordava Bargefolk",
    species: ["Halfling", "Gnome"],
    summary: "River families who crew barges up and down the Mordava and know every dock in Kordavos.",
    lore: "The Bargefolk are halfling and gnome families who live on the barges and river landings of the Mordava, which meets the Jade Sea at Kordavos. They carry the March's goods, hear its gossip, and deal with Raskov smugglers when the toll is high.",
    names: "quick and nicknamed, such as Pip Lantry, Dessa Mudwick, Corby Tull or Nell Ferriday, often with a river nickname.",
    homes: ["a family barge on the Mordava", "a river landing", "the docks of Kordavos", "a ferry house"],
  },
  {
    id: "glimmerhollow",
    name: "Glimmerhollow",
    species: ["Gnome"],
    summary: "Gnomes of hidden burrows in the hills of the Valkarr Forest, tinkers and tricksters.",
    lore: "The gnomes of Glimmerhollow keep hidden burrows in the wooded hills of the Valkarr Forest, guarded by illusions and good humor. They tinker, brew and bargain with the forest's creatures, and trade with Valkarans who know where to knock.",
    names: "bright and playful in sound, such as Fennick, Tibba, Wizzle, Orla, Nimsy or Quillon, with long family names they shorten for strangers.",
    homes: ["a burrow under the Valkarr Forest", "a tinker's workshop", "an illusion-hidden glade", "a mushroom farm in the hills"],
  },
  {
    id: "grukhar",
    name: "Grukhar Clans",
    species: ["Half-Orc"],
    summary: "Orc clans of the northern wilds, who raid, trade and sometimes sell their swords to the March.",
    lore: "The Grukhar clans are orc tribes of the northern wilds, whose raids helped break the old Valkaran Kingdom. They raid the border, trade furs and iron, and sometimes sell their swords to Kordavos. A half-orc raised among them knows both the clans' honor and the March's distrust.",
    names: "harsh in sound, such as Grusha, Throk, Ozra, Kurgan or Mogra, with a clan name earned in deeds.",
    homes: ["a clan camp in the northern hills", "a border fort taken from the March", "a mercenary company", "a hill-fort of the Grukhar"],
  },
]

/** The peoples one species may come from, in order. */
export const peoplesFor = (species: string) => PEOPLES.filter((p) => p.species.includes(species))

/** A people by id, when it may be the given species. */
export const peopleOf = (id: string | undefined, species: string) => PEOPLES.find((p) => p.id === id && p.species.includes(species))

/** What the GM knows of a hero's people, for a prompt: their lore, the sound of their names, and where they grew up. */
export function peoplePrompt(people: People, home?: string) {
  return [
    `This hero is of the ${people.name} people. ${people.lore}`,
    `${people.name} names are ${people.names}`,
    home ? `They grew up in ${home}.` : "",
  ]
    .filter(Boolean)
    .join(" ")
}
