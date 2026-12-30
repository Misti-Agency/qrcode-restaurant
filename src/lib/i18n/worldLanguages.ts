export interface WorldLanguageOption {
  code: string;
  name: string;
  nativeName: string;
  rtl?: boolean;
  popular?: boolean;
}

export const WORLD_LANGUAGES: WorldLanguageOption[] = [
  // Top Indian & Global Quick Picks
  { code: "en", name: "English", nativeName: "English", popular: true },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", popular: true },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", popular: true },
  { code: "mr", name: "Marathi", nativeName: "मराठी", popular: true },
  { code: "es", name: "Spanish", nativeName: "Español", popular: true },
  { code: "fr", name: "French", nativeName: "Français", popular: true },
  { code: "ar", name: "Arabic", nativeName: "العربية", rtl: true, popular: true },
  { code: "zh-CN", name: "Chinese (Simplified)", nativeName: "简体中文", popular: true },

  // More Indian Languages
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
  { code: "ur", name: "Urdu", nativeName: "اردو", rtl: true },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
  { code: "as", name: "Assamese", nativeName: "অসমীয়া" },
  { code: "ne", name: "Nepali", nativeName: "नेपाली" },
  { code: "si", name: "Sinhala", nativeName: "සිංහල" },

  // European Languages
  { code: "de", name: "German", nativeName: "Deutsch" },
  { code: "it", name: "Italian", nativeName: "Italiano" },
  { code: "pt", name: "Portuguese", nativeName: "Português" },
  { code: "ru", name: "Russian", nativeName: "Русский" },
  { code: "nl", name: "Dutch", nativeName: "Nederlands" },
  { code: "pl", name: "Polish", nativeName: "Polski" },
  { code: "tr", name: "Turkish", nativeName: "Türkçe" },
  { code: "uk", name: "Ukrainian", nativeName: "Українська" },
  { code: "el", name: "Greek", nativeName: "Ελληνικά" },
  { code: "sv", name: "Swedish", nativeName: "Svenska" },
  { code: "no", name: "Norwegian", nativeName: "Norsk" },
  { code: "da", name: "Danish", nativeName: "Dansk" },
  { code: "fi", name: "Finnish", nativeName: "Suomi" },
  { code: "cs", name: "Czech", nativeName: "Čeština" },
  { code: "ro", name: "Romanian", nativeName: "Română" },
  { code: "hu", name: "Hungarian", nativeName: "Magyar" },
  { code: "hr", name: "Croatian", nativeName: "Hrvatski" },
  { code: "bg", name: "Bulgarian", nativeName: "Български" },

  // Asian, Middle Eastern & African Languages
  { code: "ja", name: "Japanese", nativeName: "日本語" },
  { code: "ko", name: "Korean", nativeName: "한국어" },
  { code: "zh-TW", name: "Chinese (Traditional)", nativeName: "繁體中文" },
  { code: "th", name: "Thai", nativeName: "ไทย" },
  { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt" },
  { code: "id", name: "Indonesian", nativeName: "Bahasa Indonesia" },
  { code: "ms", name: "Malay", nativeName: "Bahasa Melayu" },
  { code: "tl", name: "Filipino / Tagalog", nativeName: "Filipino" },
  { code: "fa", name: "Persian / Farsi", nativeName: "فارسی", rtl: true },
  { code: "he", name: "Hebrew", nativeName: "עברית", rtl: true },
  { code: "sw", name: "Swahili", nativeName: "Kiswahili" },
  { code: "af", name: "Afrikaans", nativeName: "Afrikaans" },
  { code: "am", name: "Amharic", nativeName: "አማርኛ" },
  { code: "my", name: "Burmese", nativeName: "မြန်မာ" },
  { code: "km", name: "Khmer", nativeName: "ខ្មែរ" },
];

export const WORLD_LANGUAGE_MAP = new Map(
  WORLD_LANGUAGES.map((l) => [l.code, l])
);

export const CUSTOMER_UI_TEXT_EN = {
  chooseLanguageTitle: "Choose Your Language",
  chooseLanguageSubtitle: "Menu & welcome message will switch automatically",
  searchLanguagePlaceholder: "Search any world language...",
  continueToMenu: "Continue to Menu",
  searchMenuPlaceholder: "Search dishes or taste (hot, cold, spicy, sweet)...",
  all: "All",
  veg: "Veg",
  nonVeg: "Non-Veg",
  egg: "Egg",
  add: "ADD",
  outOfStock: "Out of Stock",
  customizable: "Customizable",
  selectSize: "Select Quantity / Size",
  addExtras: "Add Extras / Add-ons",
  cookingNoteLabel: "Special Cooking Instructions (Optional)",
  cookingNotePlaceholder: "e.g., Less spicy, no onion, extra crispy...",
  addToCart: "Add to Cart",
  yourCart: "Your Table Order",
  emptyCart: "Your cart is empty. Tap + ADD on any dish to begin.",
  itemsSubtotal: "Items Subtotal",
  gstTax: "GST / Tax",
  serviceCharge: "Service Charge",
  estimatedTotal: "Estimated Total",
  viewCart: "View Cart",
  placeOrderBtn: "Review & Place Order",
  phase6OrderNote:
    "Your cart is ready! Live one-tap order submission to Cashier & Kitchen activates in Phase 6.",
  noDishesFound: "No dishes match your search or filter.",
  translatingMenu: "Translating menu...",
  tableLabel: "Table",
};

export type CustomerUiKey = keyof typeof CUSTOMER_UI_TEXT_EN;
