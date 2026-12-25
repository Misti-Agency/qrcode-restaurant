import type { DietaryType } from "@/types/menu";

export const WORLDWIDE_CATEGORIES: string[] = [
  "Starters & Appetizers",
  "Soups",
  "Salads",
  "Noodles & Fried Rice",
  "Chinese & Asian",
  "Dim Sum & Momos",
  "Indian Main Course",
  "Punjabi",
  "Gujarati Special",
  "Kathiyawadi",
  "South Indian",
  "Tandoor & Kebabs",
  "Biryani & Rice",
  "Breads & Roti",
  "Thali & Combos",
  "Street Food & Chaat",
  "Pizza",
  "Pasta & Italian",
  "Burgers",
  "Sandwiches & Toasts",
  "Wraps & Rolls",
  "Mexican (Tacos & Nachos)",
  "Middle Eastern & Shawarma",
  "Japanese & Sushi",
  "Thai",
  "Korean",
  "Continental & Steaks",
  "BBQ & Grills",
  "Seafood",
  "Healthy Bowls",
  "Breakfast & Brunch",
  "Bakery & Pastries",
  "Coffee & Espresso",
  "Tea & Chai",
  "Cold Drinks & Mocktails",
  "Shakes & Smoothies",
  "Fresh Juices",
  "Desserts & Cakes",
  "Ice Cream & Gelato",
  "Sides, Fries & Dips",
  "Kids Menu",
];

export interface WorldwideDishSuggestion {
  name: string;
  category: string;
  dietary: DietaryType;
}

export const WORLDWIDE_DISHES: WorldwideDishSuggestion[] = [
  // Noodles & Fried Rice
  { name: "Veg Hakka Noodles", category: "Noodles & Fried Rice", dietary: "veg" },
  { name: "Veg Schezwan Noodles", category: "Noodles & Fried Rice", dietary: "veg" },
  { name: "Chilli Garlic Noodles", category: "Noodles & Fried Rice", dietary: "veg" },
  { name: "Singapuri Noodles", category: "Noodles & Fried Rice", dietary: "veg" },
  { name: "Chicken Hakka Noodles", category: "Noodles & Fried Rice", dietary: "non_veg" },
  { name: "Egg Hakka Noodles", category: "Noodles & Fried Rice", dietary: "egg" },
  { name: "Veg Fried Rice", category: "Noodles & Fried Rice", dietary: "veg" },
  { name: "Schezwan Fried Rice", category: "Noodles & Fried Rice", dietary: "veg" },
  { name: "Manchurian Fried Rice", category: "Noodles & Fried Rice", dietary: "veg" },
  { name: "Chicken Fried Rice", category: "Noodles & Fried Rice", dietary: "non_veg" },

  // Chinese & Asian
  { name: "Veg Manchurian Dry", category: "Chinese & Asian", dietary: "veg" },
  { name: "Veg Manchurian Gravy", category: "Chinese & Asian", dietary: "veg" },
  { name: "Paneer Chilli Dry", category: "Chinese & Asian", dietary: "veg" },
  { name: "Paneer Chilli Gravy", category: "Chinese & Asian", dietary: "veg" },
  { name: "Honey Chilli Potato", category: "Chinese & Asian", dietary: "veg" },
  { name: "Crispy Veg", category: "Chinese & Asian", dietary: "veg" },
  { name: "Spring Rolls", category: "Chinese & Asian", dietary: "veg" },
  { name: "Chicken Chilli", category: "Chinese & Asian", dietary: "non_veg" },
  { name: "Chicken Lollipop", category: "Chinese & Asian", dietary: "non_veg" },

  // Dim Sum & Momos
  { name: "Veg Steamed Momos", category: "Dim Sum & Momos", dietary: "veg" },
  { name: "Paneer Tandoori Momos", category: "Dim Sum & Momos", dietary: "veg" },
  { name: "Fried Veg Momos", category: "Dim Sum & Momos", dietary: "veg" },
  { name: "Chicken Steamed Momos", category: "Dim Sum & Momos", dietary: "non_veg" },

  // Soups & Salads
  { name: "Manchow Soup", category: "Soups", dietary: "veg" },
  { name: "Hot & Sour Soup", category: "Soups", dietary: "veg" },
  { name: "Sweet Corn Soup", category: "Soups", dietary: "veg" },
  { name: "Cream of Tomato Soup", category: "Soups", dietary: "veg" },
  { name: "Lemon Coriander Soup", category: "Soups", dietary: "veg" },
  { name: "Caesar Salad", category: "Salads", dietary: "veg" },
  { name: "Greek Salad", category: "Salads", dietary: "veg" },
  { name: "Green Garden Salad", category: "Salads", dietary: "veg" },

  // Starters & Tandoor
  { name: "Hara Bhara Kabab", category: "Starters & Appetizers", dietary: "veg" },
  { name: "Cheese Corn Balls", category: "Starters & Appetizers", dietary: "veg" },
  { name: "Crispy Corn", category: "Starters & Appetizers", dietary: "veg" },
  { name: "Dahi Ke Sholey", category: "Starters & Appetizers", dietary: "veg" },
  { name: "Paneer Pakoda", category: "Starters & Appetizers", dietary: "veg" },
  { name: "Paneer Tikka", category: "Tandoor & Kebabs", dietary: "veg" },
  { name: "Malai Paneer Tikka", category: "Tandoor & Kebabs", dietary: "veg" },
  { name: "Tandoori Chicken", category: "Tandoor & Kebabs", dietary: "non_veg" },
  { name: "Chicken Tikka", category: "Tandoor & Kebabs", dietary: "non_veg" },
  { name: "Chicken Seekh Kebab", category: "Tandoor & Kebabs", dietary: "non_veg" },
  { name: "Mutton Seekh Kebab", category: "Tandoor & Kebabs", dietary: "non_veg" },

  // Punjabi & Indian Main Course
  { name: "Paneer Tikka Masala", category: "Punjabi", dietary: "veg" },
  { name: "Paneer Butter Masala", category: "Punjabi", dietary: "veg" },
  { name: "Kadai Paneer", category: "Punjabi", dietary: "veg" },
  { name: "Shahi Paneer", category: "Punjabi", dietary: "veg" },
  { name: "Palak Paneer", category: "Punjabi", dietary: "veg" },
  { name: "Paneer Toofani", category: "Punjabi", dietary: "veg" },
  { name: "Paneer Angara", category: "Punjabi", dietary: "veg" },
  { name: "Kaju Curry", category: "Punjabi", dietary: "veg" },
  { name: "Kaju Paneer Masala", category: "Punjabi", dietary: "veg" },
  { name: "Veg Kolhapuri", category: "Punjabi", dietary: "veg" },
  { name: "Mix Veg Curry", category: "Punjabi", dietary: "veg" },
  { name: "Malai Kofta", category: "Punjabi", dietary: "veg" },
  { name: "Dal Makhani", category: "Punjabi", dietary: "veg" },
  { name: "Dal Tadka", category: "Punjabi", dietary: "veg" },
  { name: "Dal Fry", category: "Punjabi", dietary: "veg" },
  { name: "Chole Masala", category: "Punjabi", dietary: "veg" },
  { name: "Butter Chicken", category: "Indian Main Course", dietary: "non_veg" },
  { name: "Chicken Tikka Masala", category: "Indian Main Course", dietary: "non_veg" },
  { name: "Kadai Chicken", category: "Indian Main Course", dietary: "non_veg" },
  { name: "Mutton Rogan Josh", category: "Indian Main Course", dietary: "non_veg" },
  { name: "Egg Curry", category: "Indian Main Course", dietary: "egg" },
  { name: "Egg Bhurji", category: "Indian Main Course", dietary: "egg" },

  // Gujarati & Kathiyawadi
  { name: "Gujarati Thali", category: "Thali & Combos", dietary: "veg" },
  { name: "Punjabi Thali", category: "Thali & Combos", dietary: "veg" },
  { name: "Undhiyu", category: "Gujarati Special", dietary: "veg" },
  { name: "Khichdi Kadhi", category: "Gujarati Special", dietary: "veg" },
  { name: "Khaman Dhokla", category: "Gujarati Special", dietary: "veg" },
  { name: "Surti Locho", category: "Gujarati Special", dietary: "veg" },
  { name: "Fafda Jalebi", category: "Gujarati Special", dietary: "veg" },
  { name: "Thepla", category: "Gujarati Special", dietary: "veg" },
  { name: "Sev Tameta Nu Shaak", category: "Kathiyawadi", dietary: "veg" },
  { name: "Lasaniya Batata", category: "Kathiyawadi", dietary: "veg" },
  { name: "Ringan No Olo", category: "Kathiyawadi", dietary: "veg" },
  { name: "Vagharelo Rotlo", category: "Kathiyawadi", dietary: "veg" },
  { name: "Dahi Tikhari", category: "Kathiyawadi", dietary: "veg" },

  // Breads & Roti / Rice & Biryani
  { name: "Butter Naan", category: "Breads & Roti", dietary: "veg" },
  { name: "Garlic Naan", category: "Breads & Roti", dietary: "veg" },
  { name: "Cheese Garlic Naan", category: "Breads & Roti", dietary: "veg" },
  { name: "Tandoori Roti", category: "Breads & Roti", dietary: "veg" },
  { name: "Butter Roti", category: "Breads & Roti", dietary: "veg" },
  { name: "Lachha Paratha", category: "Breads & Roti", dietary: "veg" },
  { name: "Bajra Rotlo", category: "Breads & Roti", dietary: "veg" },
  { name: "Jeera Rice", category: "Biryani & Rice", dietary: "veg" },
  { name: "Veg Pulao", category: "Biryani & Rice", dietary: "veg" },
  { name: "Veg Hyderabadi Biryani", category: "Biryani & Rice", dietary: "veg" },
  { name: "Paneer Dum Biryani", category: "Biryani & Rice", dietary: "veg" },
  { name: "Chicken Dum Biryani", category: "Biryani & Rice", dietary: "non_veg" },
  { name: "Mutton Biryani", category: "Biryani & Rice", dietary: "non_veg" },
  { name: "Egg Biryani", category: "Biryani & Rice", dietary: "egg" },

  // South Indian
  { name: "Masala Dosa", category: "South Indian", dietary: "veg" },
  { name: "Mysore Masala Dosa", category: "South Indian", dietary: "veg" },
  { name: "Cheese Paper Dosa", category: "South Indian", dietary: "veg" },
  { name: "Rava Masala Dosa", category: "South Indian", dietary: "veg" },
  { name: "Idli Sambar", category: "South Indian", dietary: "veg" },
  { name: "Medu Vada", category: "South Indian", dietary: "veg" },
  { name: "Onion Uttapam", category: "South Indian", dietary: "veg" },

  // Street Food & Chaat
  { name: "Pav Bhaji", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Cheese Pav Bhaji", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Vada Pav", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Dabeli", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Pani Puri", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Sev Puri", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Dahi Puri", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Samosa Chaat", category: "Street Food & Chaat", dietary: "veg" },
  { name: "Chole Bhature", category: "Street Food & Chaat", dietary: "veg" },

  // Pizza & Pasta
  { name: "Margherita Pizza", category: "Pizza", dietary: "veg" },
  { name: "Farmhouse Veg Pizza", category: "Pizza", dietary: "veg" },
  { name: "Paneer Tandoori Pizza", category: "Pizza", dietary: "veg" },
  { name: "Cheese Burst Pizza", category: "Pizza", dietary: "veg" },
  { name: "Peri Peri Veg Pizza", category: "Pizza", dietary: "veg" },
  { name: "Pepperoni Pizza", category: "Pizza", dietary: "non_veg" },
  { name: "BBQ Chicken Pizza", category: "Pizza", dietary: "non_veg" },
  { name: "White Sauce Pasta (Alfredo)", category: "Pasta & Italian", dietary: "veg" },
  { name: "Red Sauce Pasta (Arrabbiata)", category: "Pasta & Italian", dietary: "veg" },
  { name: "Pink Sauce Pasta", category: "Pasta & Italian", dietary: "veg" },
  { name: "Pesto Pasta", category: "Pasta & Italian", dietary: "veg" },
  { name: "Mac & Cheese", category: "Pasta & Italian", dietary: "veg" },
  { name: "Veg Lasagna", category: "Pasta & Italian", dietary: "veg" },

  // Burgers, Sandwiches, Wraps, Sides
  { name: "Classic Veg Burger", category: "Burgers", dietary: "veg" },
  { name: "Crispy Aloo Tikki Burger", category: "Burgers", dietary: "veg" },
  { name: "Paneer Makhani Burger", category: "Burgers", dietary: "veg" },
  { name: "Double Cheese Burger", category: "Burgers", dietary: "veg" },
  { name: "Crispy Chicken Burger", category: "Burgers", dietary: "non_veg" },
  { name: "Veg Club Grilled Sandwich", category: "Sandwiches & Toasts", dietary: "veg" },
  { name: "Cheese Chutney Sandwich", category: "Sandwiches & Toasts", dietary: "veg" },
  { name: "Bombay Masala Grill Sandwich", category: "Sandwiches & Toasts", dietary: "veg" },
  { name: "Paneer Tikka Sandwich", category: "Sandwiches & Toasts", dietary: "veg" },
  { name: "Paneer Kathi Roll", category: "Wraps & Rolls", dietary: "veg" },
  { name: "Veg Frankie", category: "Wraps & Rolls", dietary: "veg" },
  { name: "Classic Salted French Fries", category: "Sides, Fries & Dips", dietary: "veg" },
  { name: "Peri Peri French Fries", category: "Sides, Fries & Dips", dietary: "veg" },
  { name: "Cheesy Loaded Fries", category: "Sides, Fries & Dips", dietary: "veg" },
  { name: "Garlic Bread with Cheese", category: "Sides, Fries & Dips", dietary: "veg" },
  { name: "Onion Rings", category: "Sides, Fries & Dips", dietary: "veg" },

  // Global: Mexican, Middle Eastern, Thai, Japanese, Korean, Continental, Seafood
  { name: "Loaded Nachos with Salsa", category: "Mexican (Tacos & Nachos)", dietary: "veg" },
  { name: "Veg Tacos", category: "Mexican (Tacos & Nachos)", dietary: "veg" },
  { name: "Veg Burrito Bowl", category: "Mexican (Tacos & Nachos)", dietary: "veg" },
  { name: "Cheese Quesadilla", category: "Mexican (Tacos & Nachos)", dietary: "veg" },
  { name: "Chicken Shawarma Roll", category: "Middle Eastern & Shawarma", dietary: "non_veg" },
  { name: "Falafel Wrap", category: "Middle Eastern & Shawarma", dietary: "veg" },
  { name: "Hummus with Pita Bread", category: "Middle Eastern & Shawarma", dietary: "veg" },
  { name: "Pad Thai Noodles", category: "Thai", dietary: "veg" },
  { name: "Thai Green Curry with Rice", category: "Thai", dietary: "veg" },
  { name: "Thai Red Curry with Rice", category: "Thai", dietary: "veg" },
  { name: "Veg Sushi Roll", category: "Japanese & Sushi", dietary: "veg" },
  { name: "California Sushi Roll", category: "Japanese & Sushi", dietary: "non_veg" },
  { name: "Veg Ramen Bowl", category: "Japanese & Sushi", dietary: "veg" },
  { name: "Korean Bibimbap", category: "Korean", dietary: "veg" },
  { name: "Korean Ramen Noodles", category: "Korean", dietary: "veg" },
  { name: "Veg Sizzler", category: "Continental & Steaks", dietary: "veg" },
  { name: "Grilled Chicken Steak", category: "Continental & Steaks", dietary: "non_veg" },
  { name: "Fish Tikka", category: "Seafood", dietary: "non_veg" },
  { name: "Fish & Chips", category: "Seafood", dietary: "non_veg" },
  { name: "Butter Garlic Prawns", category: "Seafood", dietary: "non_veg" },

  // Breakfast, Bakery, Drinks & Desserts
  { name: "Avocado Toast", category: "Breakfast & Brunch", dietary: "veg" },
  { name: "Pancakes with Maple Syrup", category: "Breakfast & Brunch", dietary: "veg" },
  { name: "Cheese Omelette", category: "Breakfast & Brunch", dietary: "egg" },
  { name: "Butter Croissant", category: "Bakery & Pastries", dietary: "veg" },
  { name: "Espresso", category: "Coffee & Espresso", dietary: "veg" },
  { name: "Cappuccino", category: "Coffee & Espresso", dietary: "veg" },
  { name: "Cafe Latte", category: "Coffee & Espresso", dietary: "veg" },
  { name: "Americano", category: "Coffee & Espresso", dietary: "veg" },
  { name: "Classic Cold Coffee", category: "Coffee & Espresso", dietary: "veg" },
  { name: "Hazelnut Cold Coffee", category: "Coffee & Espresso", dietary: "veg" },
  { name: "Mocha Frappe", category: "Coffee & Espresso", dietary: "veg" },
  { name: "Masala Chai", category: "Tea & Chai", dietary: "veg" },
  { name: "Green Tea", category: "Tea & Chai", dietary: "veg" },
  { name: "Lemon Iced Tea", category: "Tea & Chai", dietary: "veg" },
  { name: "Peach Iced Tea", category: "Tea & Chai", dietary: "veg" },
  { name: "Oreo Thick Shake", category: "Shakes & Smoothies", dietary: "veg" },
  { name: "KitKat Shake", category: "Shakes & Smoothies", dietary: "veg" },
  { name: "Belgian Chocolate Shake", category: "Shakes & Smoothies", dietary: "veg" },
  { name: "Mango Smoothie", category: "Shakes & Smoothies", dietary: "veg" },
  { name: "Virgin Mojito", category: "Cold Drinks & Mocktails", dietary: "veg" },
  { name: "Blue Lagoon Mocktail", category: "Cold Drinks & Mocktails", dietary: "veg" },
  { name: "Fresh Lime Soda", category: "Cold Drinks & Mocktails", dietary: "veg" },
  { name: "Sweet Lassi", category: "Cold Drinks & Mocktails", dietary: "veg" },
  { name: "Masala Chaas (Buttermilk)", category: "Cold Drinks & Mocktails", dietary: "veg" },
  { name: "Mineral Water Bottle", category: "Cold Drinks & Mocktails", dietary: "veg" },
  { name: "Watermelon Fresh Juice", category: "Fresh Juices", dietary: "veg" },
  { name: "Belgian Chocolate Waffle", category: "Desserts & Cakes", dietary: "veg" },
  { name: "Sizzling Brownie with Ice Cream", category: "Desserts & Cakes", dietary: "veg" },
  { name: "Chocolate Truffle Pastry", category: "Desserts & Cakes", dietary: "veg" },
  { name: "New York Cheesecake", category: "Desserts & Cakes", dietary: "veg" },
  { name: "Tiramisu", category: "Desserts & Cakes", dietary: "veg" },
  { name: "Gulab Jamun", category: "Desserts & Cakes", dietary: "veg" },
  { name: "Rasmalai", category: "Desserts & Cakes", dietary: "veg" },
  { name: "Vanilla Ice Cream Scoop", category: "Ice Cream & Gelato", dietary: "veg" },
];

export interface WorldwideExtraSuggestion {
  name: string;
  defaultPortion: string;
}

export const WORLDWIDE_EXTRAS: WorldwideExtraSuggestion[] = [
  { name: "Extra Onion", defaultPortion: "50g" },
  { name: "Extra Cheese", defaultPortion: "30g" },
  { name: "Extra Mozzarella Cheese", defaultPortion: "40g" },
  { name: "Cheese Burst Upgrade", defaultPortion: "50g" },
  { name: "Extra Butter", defaultPortion: "20g" },
  { name: "Extra Paneer", defaultPortion: "50g" },
  { name: "Extra Sweet Corn", defaultPortion: "40g" },
  { name: "Extra Mushroom", defaultPortion: "40g" },
  { name: "Extra Capsicum / Bell Pepper", defaultPortion: "40g" },
  { name: "Extra Jalapenos", defaultPortion: "25g" },
  { name: "Extra Black Olives", defaultPortion: "25g" },
  { name: "Extra Tomato", defaultPortion: "40g" },
  { name: "Extra Mayonnaise Dip", defaultPortion: "30g" },
  { name: "Extra Garlic Dip", defaultPortion: "30g" },
  { name: "Extra Schezwan Sauce", defaultPortion: "30g" },
  { name: "Extra Salsa Dip", defaultPortion: "30g" },
  { name: "Extra Peri Peri Sprinkle", defaultPortion: "10g" },
  { name: "Extra Pav", defaultPortion: "2 pcs" },
  { name: "Extra Roti", defaultPortion: "1 pc" },
  { name: "Extra Roasted Papad", defaultPortion: "1 pc" },
  { name: "Extra Raita", defaultPortion: "100g" },
  { name: "Extra Gravy", defaultPortion: "100g" },
  { name: "Extra French Fries", defaultPortion: "100g" },
  { name: "Extra Chicken", defaultPortion: "60g" },
  { name: "Extra Boiled Egg", defaultPortion: "1 pc" },
  { name: "Extra Espresso Shot", defaultPortion: "30ml" },
  { name: "Extra Whipped Cream", defaultPortion: "25g" },
  { name: "Extra Vanilla Ice Cream Scoop", defaultPortion: "1 scoop" },
  { name: "Extra Chocolate Syrup", defaultPortion: "20ml" },
  { name: "Extra Choco Chips", defaultPortion: "20g" },
  { name: "Oat / Almond Milk Upgrade", defaultPortion: "150ml" },
  { name: "Extra Lemon & Green Chilli", defaultPortion: "1 serve" },
];

// Common spelling aliases so real-world typos match accurately without false positives
const SPELLING_ALIASES: Record<string, string> = {
  nudools: "noodles",
  noodels: "noodles",
  nudels: "noodles",
  nudal: "noodles",
  nudals: "noodles",
  panir: "paneer",
  pneer: "paneer",
  piza: "pizza",
  pija: "pizza",
  burgur: "burger",
  bargar: "burger",
  biriyani: "biryani",
  briyani: "biryani",
  momoz: "momos",
  momo: "momos",
  sandwitch: "sandwich",
  sandvich: "sandwich",
  manchuriyan: "manchurian",
  machurian: "manchurian",
  shezwan: "schezwan",
  sejwan: "schezwan",
  onlion: "onion",
  oniyon: "onion",
  chiz: "cheese",
  cheez: "cheese",
  chees: "cheese",
  cofi: "coffee",
  cofee: "coffee",
  kofi: "coffee",
  fride: "fried",
  fraid: "fried",
  chiken: "chicken",
  chikn: "chicken",
  chikan: "chicken",
  dosa: "dosa",
  dhosa: "dosa",
  pavbhaji: "pav bhaji",
  panipuri: "pani puri",
  vadapav: "vada pav",
  gujrati: "gujarati",
  panjabi: "punjabi",
  kathiyavadi: "kathiyawadi",
};

function normalizeQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => SPELLING_ALIASES[w] || w)
    .join(" ");
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

// Strict & accurate matcher: every typed word must genuinely match a word in the candidate
export function strictSearchScore(rawQuery: string, candidate: string): number {
  const q = normalizeQuery(rawQuery);
  if (!q) return 10;

  const c = candidate.toLowerCase();
  if (c === q) return 100;
  if (c.startsWith(q)) return 95;
  if (c.includes(q)) return 88;

  const qWords = q.split(/\s+/).filter(Boolean);
  const cWords = c.split(/[\s&/()-]+/).filter(Boolean);

  for (const qw of qWords) {
    const wordMatches = cWords.some((cw) => {
      if (cw.startsWith(qw) || cw.includes(qw)) return true;
      // Allow 1-2 character typo only for words of length >= 4
      if (qw.length >= 4 && cw.length >= 4) {
        const maxEdits = qw.length >= 6 ? 2 : 1;
        return editDistance(qw, cw) <= maxEdits;
      }
      return false;
    });
    if (!wordMatches) {
      return 0; // Reject unrelated items!
    }
  }

  return 78;
}

export function getAllCategoryOptions(existingNames: string[]): string[] {
  const seen = new Set<string>();
  const combined: string[] = [];
  for (const name of [...existingNames, ...WORLDWIDE_CATEGORIES]) {
    const key = name.trim().toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      combined.push(name);
    }
  }
  return combined;
}

export function searchWorldwideCategories(
  query: string,
  existingNames: string[]
): string[] {
  const all = getAllCategoryOptions(existingNames);
  const q = query.trim();

  // If empty OR already an exact category name, show the full clean list so user can easily switch!
  if (!q || all.some((c) => c.toLowerCase() === q.toLowerCase())) {
    return all;
  }

  return all
    .map((name) => ({ name, score: strictSearchScore(q, name) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.name);
}

export function searchWorldwideDishes(
  query: string,
  selectedCategory: string
): WorldwideDishSuggestion[] {
  const q = query.trim();
  const cat = selectedCategory.trim().toLowerCase();

  const categoryDishes = cat
    ? WORLDWIDE_DISHES.filter((d) => d.category.toLowerCase() === cat)
    : [];

  // If dish input is empty OR exact match to an already selected dish, show dishes of the chosen Category!
  const isExactSelected =
    q !== "" && WORLDWIDE_DISHES.some((d) => d.name.toLowerCase() === q.toLowerCase());

  if (!q || isExactSelected) {
    if (categoryDishes.length > 0) {
      return categoryDishes;
    }
    return WORLDWIDE_DISHES.slice(0, 15);
  }

  // Otherwise search accurately across dishes, giving a bonus to dishes in the selected category
  return WORLDWIDE_DISHES.map((dish) => {
    const nameScore = strictSearchScore(q, dish.name);
    if (nameScore === 0) return { dish, score: 0 };
    const sameCategoryBonus =
      cat && dish.category.toLowerCase() === cat ? 15 : 0;
    return { dish, score: nameScore + sameCategoryBonus };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.dish);
}

export function searchWorldwideExtras(query: string): WorldwideExtraSuggestion[] {
  const q = query.trim();
  if (!q || WORLDWIDE_EXTRAS.some((e) => e.name.toLowerCase() === q.toLowerCase())) {
    return WORLDWIDE_EXTRAS;
  }

  return WORLDWIDE_EXTRAS.map((extra) => ({
    extra,
    score: strictSearchScore(q, extra.name),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.extra);
}
