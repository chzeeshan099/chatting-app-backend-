// Comprehensive Bad Words Dictionary for Asian Languages
// This file contains offensive words in various Asian languages
// Use with caution and for content moderation purposes only

export const asianBadWords = {
  // Urdu/Hindi Category
  urduHindi: [
    "bsdk",
    "behenchod",
    "madarchod",
    "bhenchod",
    "mc bc",
    "bc mc",
    "gandu",
    "chutiya",
    "lund",
    "randi",
    "bhosdi",
    "gaand",
    "chut",
    "harami",
    "kamina",
    "saala",
    "kutti",
    "chakka",
    "hijra",
    "bhadwa",
    "lauda",
    "laudu",
    "lavda",
    "bhosada",
    "chodu",
    "kanjar",
    "dalaal",
    "teri maa",
    "teri behen",
    "maa ki",
    "baap ki",
    "behen ki",
    "ullu ka pattha",
    "gadhe ka baccha",
    "suar ka baccha",
    "kutte ka bacha",
  ],

  // Punjabi Category
  punjabi: [
    "bhen di",
    "pudi",
    "fuddi",
    "phuddi",
    "kudi di",
    "maa di",
    "baap da",
    "kameeni",
    "kamini",
    "raundi",
    "lundya",
    "tattu",
    "bhainchod",
    "pendu",
  ],

  // Bengali Category
  bengali: [
    "choda",
    "chudi",
    "tor ma",
    "tor baba",
    "bokachoda",
    "magir put",
    "khanki",
    "bessha",
    "shuorer baccha",
    "kutta baccha",
    "harami baccha",
  ],

  // Tamil Category
  tamil: [
    "ommala",
    "koothi",
    "thevdiya",
    "naaye",
    "punda",
    "mayiru",
    "poda",
    "maire",
  ],

  // Telugu Category
  telugu: ["kodaka", "gudda", "boothulu", "dengey", "lanja", "gaaju"],

  // Gujarati Category
  gujarati: ["gando", "madarchod", "randibaaz", "bhosdina", "lavdo"],

  // Malayalam Category
  malayalam: ["poorimone", "thevidichi", "kunna", "poore", "myre"],

  // Marathi Category
  marathi: ["zhavadya", "randi", "randyaa", "lavda", "bhikari"],

  // Text speak and abbreviations
  textSpeak: [
    "wtf",
    "stfu",
    "gtfo",
    "fml",
    "pos",
    "sob",
    "mf",
    "mofo",
    "smh",
    "omfg",
  ],

  // Symbol variations (to avoid detection)
  symbolVariations: [
    "ch0d",
    "b3h3n",
    "m@d@r",
    "l@ud@",
    "g@nd",
    "ch0t",
    "r@nd1",
    "gandhuu",
    "chutiyaa",
    "lunddd",
    "randiii",
    "bsdkkk",
    "mcbc",
    "bcmc",
  ],

  // Severity levels
  severityLevels: {
    high: ["madarchod", "behenchod", "bsdk", "randi", "lund", "chut", "gaand"],
    medium: ["gandu", "chutiya", "harami", "kamina", "saala", "kutti"],
    low: ["ullu", "gadha", "bewakoof", "pagal", "mental"],
  },
};

// Function to get all bad words as a flat array
export function getAllBadWords() {
  const allWords = [];

  // Add all category words
  Object.values(asianBadWords).forEach((category) => {
    if (Array.isArray(category)) {
      allWords.push(...category);
    } else if (typeof category === "object") {
      // Handle severity levels object
      Object.values(category).forEach((severityArray) => {
        if (Array.isArray(severityArray)) {
          allWords.push(...severityArray);
        }
      });
    }
  });

  return [...new Set(allWords)]; // Remove duplicates
}

// Function to check word severity
export function getWordSeverity(word) {
  const normalizedWord = word.toLowerCase().trim();

  if (asianBadWords.severityLevels.high.includes(normalizedWord)) {
    return "high";
  } else if (asianBadWords.severityLevels.medium.includes(normalizedWord)) {
    return "medium";
  } else if (asianBadWords.severityLevels.low.includes(normalizedWord)) {
    return "low";
  }

  return "unknown";
}

// Function to detect language category
export function detectLanguageCategory(text) {
  const normalizedText = text.toLowerCase();
  const detectedCategories = [];

  Object.entries(asianBadWords).forEach(([category, words]) => {
    if (Array.isArray(words)) {
      const found = words.some((word) =>
        normalizedText.includes(word.toLowerCase())
      );
      if (found) {
        detectedCategories.push(category);
      }
    }
  });

  return detectedCategories;
}

export default asianBadWords;
