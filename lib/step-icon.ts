// A picture for a step nobody picked one for, guessed from its words ("Morning pills" → 💊).
// A grown-up's steps are typed quickly on the phone; on the wall, the picture is half the reminder.
// (First match wins, so the specific ones come first: "Water the plants" is a plant, not a drink.)

const GUESSES: [RegExp, string][] = [
  [/\b(pills?|medicine|meds?|medication|vitamins?|tablets?|insulin|inhaler|eye ?drops)\b/i, "💊"],
  [/\b(blood pressure|blood sugar|glucose|weigh|weight|temperature)\b/i, "🩺"],
  [/\b(breakfast|cereal|oatmeal)\b/i, "🥣"],
  [/\b(lunch(es)?|sandwich)\b/i, "🥪"],
  [/\b(dinner|supper)\b/i, "🍽️"],
  [/\b(cats?|kitty|kitten)\b/i, "🐈"],
  [/\b(dogs?|puppy)\b/i, "🐕"],
  [/\b(plants?|garden|flowers?)\b/i, "🪴"],
  [/\b(teeth|dentures|floss)\b/i, "🪥"],
  [/\b(shower|bath)\b/i, "🛁"],
  [/\b(dress(ed)?|clothes)\b/i, "👕"],
  [/\b(walk|stroll|exercise|stretch(es)?|workout)\b/i, "👟"],
  [/\b(door|lock|keys?)\b/i, "🔑"],
  [/\b(dish(es)?|dishwasher|kitchen)\b/i, "🧽"],
  [/\b(laundry|washing)\b/i, "🧺"],
  [/\b(trash|garbage|bins?|recycling)\b/i, "🗑️"],
  [/\b(read|book|bible|devotions?|pray(er)?)\b/i, "📖"],
  [/\b(plan|calendar|schedule)\b/i, "🗓️"],
  [/\b(backpack|bag|pack)\b/i, "🎒"],
  [/\b(bed|sleep|nap|rest)\b/i, "🛏️"],
  [/\b(tidy|clean|sweep|vacuum)\b/i, "🧹"],
  [/\b(water|drink)\b/i, "💧"],
  [/\b(snack|fruit|apple)\b/i, "🍎"],
];

export function guessStepIcon(label: string): string | null {
  for (const [re, icon] of GUESSES) if (re.test(label)) return icon;
  return null;
}
