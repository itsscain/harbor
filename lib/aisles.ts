// Groceries by aisle: which part of the store a thing is in, from its category when it has one,
// else from its name. Pure — the wall and the phone sort a long grocery list the same way.

export type Aisle = { key: string; name: string; icon: string };

const A = {
  produce: { key: "produce", name: "Produce", icon: "🥦" },
  bakery: { key: "bakery", name: "Bread", icon: "🍞" },
  meat: { key: "meat", name: "Meat & deli", icon: "🥩" },
  dairy: { key: "dairy", name: "Dairy & fridge", icon: "🥛" },
  frozen: { key: "frozen", name: "Frozen", icon: "🧊" },
  breakfast: { key: "breakfast", name: "Breakfast", icon: "🥣" },
  pantry: { key: "pantry", name: "Pantry", icon: "🥫" },
  snacks: { key: "snacks", name: "Snacks", icon: "🍿" },
  drinks: { key: "drinks", name: "Drinks", icon: "🧃" },
  home: { key: "home", name: "Home & care", icon: "🧽" },
  other: { key: "other", name: "Everything else", icon: "🛒" },
} satisfies Record<string, Aisle>;

/** In the order you'd walk the store. */
export const AISLES: Aisle[] = Object.values(A);

const CATEGORY: [RegExp, Aisle][] = [
  [/produce|fruit|veg/i, A.produce],
  [/bread|baker/i, A.bakery],
  [/meat|seafood|beef|chicken|pork|poultry|deli|fish/i, A.meat],
  [/frozen|freezer/i, A.frozen],
  [/dairy|fridge|refrig|leftover|cheese|egg/i, A.dairy],
  [/breakfast|cereal/i, A.breakfast],
  [/snack|candy|cookie|sweet/i, A.snacks],
  [/beverage|drink/i, A.drinks],
  [/pantry|canned|jar|pasta|grain|starch|sauce|condiment|spice|season|baking|oil|dry good|meal kit|mix|soup/i, A.pantry],
  [/house|clean|personal|care|health|baby|paper|laundry|pet|toilet/i, A.home],
];

const word = (list: string) => new RegExp(`\\b(?:${list})(?:e?s)?\\b`, "i");
/** First match wins, so the tricky ones come first (peanut butter isn't dairy). */
const NAME: [RegExp, Aisle][] = [
  [word("paper towel|toilet paper|tissue|napkin|paper plate|trash bag|garbage bag|sponge|soap|shampoo|conditioner|detergent|dryer sheet|bleach|cleaner|wipe|diaper|toothpaste|toothbrush|floss|battery|batterie|foil|plastic wrap|ziploc|light bulb|(?:dog|cat) (?:food|litter|treat)|litter|deodorant|lotion|band-?aid|medicine|vitamin|razor|pull-?up"), A.home],
  [word("ice cream|popsicle|frozen [a-z ]+|fries|tater tot|nugget|fish stick|waffle|eggo|frozen"), A.frozen],
  [word("peanut butter|apple sauce|applesauce|tomato sauce|tomato paste|(?:chicken|beef|vegetable) broth|broth|stock|soup|rice|pasta|noodle|spaghetti|macaroni|mac (?:and|&|n) cheese|ramen|sauce|salsa|bean|lentil|flour|sugar|oil|salt|black pepper|spice|seasoning|cinnamon|vanilla|ketchup|mustard|mayo|mayonnaise|jelly|jam|honey|syrup|vinegar|ranch|dressing|taco (?:shell|seasoning)|taco|stuffing|bouillon|baking (?:soda|powder)|yeast|chocolate chip|tuna|canned [a-z ]+|olive|pickle"), A.pantry],
  [word("fruit snack|granola bar|chip|cracker|cookie|popcorn|pretzel|candy|chocolate|gummies|gummy|goldfish|trail mix|nut|almond|jerky|marshmallow|snack"), A.snacks],
  [word("creamer|milk|egg|cheese|cheddar|mozzarella|parmesan|yogurt|butter|margarine|cream|sour cream|cream cheese|half and half|cottage cheese|string cheese|gogurt"), A.dairy],
  [word("cereal|oat|oatmeal|pancake mix|pancake|granola|pop-?tart|grit"), A.breakfast],
  [word("bread|bun|roll|bagel|tortilla|muffin|english muffin|pita|croissant|wrap|donut|doughnut"), A.bakery],
  [word("water|juice|soda|pop|coffee|tea|lemonade|coke|sprite|gatorade|kool-?aid|capri sun|seltzer"), A.drinks],
  [word("chicken|beef|turkey|ham|bacon|sausage|pork|steak|fish|salmon|shrimp|hot dog|lunch ?meat|pepperoni|meatball|rib|roast|brat|hamburger"), A.meat],
  [word("apple|banana|orange|grape|strawberry|strawberrie|blueberry|blueberrie|raspberry|raspberrie|berry|berrie|lemon|lime|avocado|tomato|potato|onion|garlic|carrot|celery|lettuce|salad|spinach|broccoli|cauliflower|cucumber|pepper|mushroom|corn|squash|zucchini|watermelon|melon|cantaloupe|pear|peach|pineapple|mango|kiwi|cilantro|parsley|ginger|kale|cabbage|green bean|clementine|cherry|cherrie|asparagus|radish"), A.produce],
];

export function aisleOf(item: { name: string; category?: string | null }): Aisle {
  const c = item.category?.trim();
  if (c) for (const [re, a] of CATEGORY) if (re.test(c)) return a;
  for (const [re, a] of NAME) if (re.test(item.name)) return a;
  return A.other;
}

/** The items under their aisles, in the order of the store (aisles with nothing left out). */
export function byAisle<T extends { name: string; category?: string | null }>(items: T[]): { aisle: Aisle; items: T[] }[] {
  const at = new Map<string, T[]>();
  for (const i of items) {
    const k = aisleOf(i).key;
    const list = at.get(k);
    if (list) list.push(i);
    else at.set(k, [i]);
  }
  return AISLES.filter((a) => at.has(a.key)).map((aisle) => ({ aisle, items: at.get(aisle.key)! }));
}
