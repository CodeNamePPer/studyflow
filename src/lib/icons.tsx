import {
  BookOpen,
  Brain,
  Briefcase,
  Calendar,
  Camera,
  CircleCheck,
  Code,
  Coffee,
  Compass,
  Database,
  Dumbbell,
  FileText,
  Flag,
  Flame,
  Flower2,
  Gamepad2,
  GraduationCap,
  Heart,
  House,
  Inbox,
  Laptop,
  Leaf,
  Lightbulb,
  ListTodo,
  Mail,
  Moon,
  Music,
  Palette,
  PenTool,
  Phone,
  Pin,
  Plane,
  Rocket,
  ShoppingCart,
  Sparkles,
  Star,
  Sun,
  Target,
  Trophy,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

/** Icons offered in pickers. Stored by name, so data stays portable (e.g. to Supabase). */
export const ICON_SET: Record<string, LucideIcon> = {
  "list-todo": ListTodo,
  "circle-check": CircleCheck,
  pin: Pin,
  star: Star,
  flame: Flame,
  zap: Zap,
  target: Target,
  rocket: Rocket,
  briefcase: Briefcase,
  "book-open": BookOpen,
  laptop: Laptop,
  code: Code,
  palette: Palette,
  "pen-tool": PenTool,
  phone: Phone,
  mail: Mail,
  "shopping-cart": ShoppingCart,
  wallet: Wallet,
  dumbbell: Dumbbell,
  utensils: Utensils,
  coffee: Coffee,
  house: House,
  plane: Plane,
  camera: Camera,
  music: Music,
  "gamepad-2": Gamepad2,
  "graduation-cap": GraduationCap,
  lightbulb: Lightbulb,
  brain: Brain,
  sparkles: Sparkles,
  calendar: Calendar,
  compass: Compass,
  trophy: Trophy,
  flag: Flag,
  heart: Heart,
  "flower-2": Flower2,
  leaf: Leaf,
  sun: Sun,
  moon: Moon,
  inbox: Inbox,
  database: Database,
  "file-text": FileText,
};

export const ICONS = Object.keys(ICON_SET);
export const DEFAULT_ICON = "list-todo";

/** Emoji from older data and imports, mapped to the closest Lucide icon. */
const EMOJI: Record<string, string> = {
  "📝": "list-todo", "✅": "circle-check", "📌": "pin", "⭐": "star", "🌟": "sparkles", "🔥": "flame",
  "⚡": "zap", "🎯": "target", "🚀": "rocket", "💼": "briefcase", "📚": "book-open", "💻": "laptop",
  "🎨": "palette", "📞": "phone", "✉️": "mail", "🛒": "shopping-cart", "🏃": "dumbbell", "💪": "dumbbell",
  "🍜": "utensils", "🧹": "house", "💡": "lightbulb", "🎵": "music", "📅": "calendar", "🧠": "brain",
  "🌸": "flower-2", "🌙": "moon", "🧭": "compass", "🏆": "trophy", "🗂️": "database", "📥": "inbox",
  "⚔️": "zap", "🐉": "flame", "🛡️": "flag", "🗡️": "zap", "🔮": "sparkles", "🎮": "gamepad-2",
  "✈️": "plane", "📷": "camera", "☕": "coffee", "🏠": "house", "❤️": "heart", "🌿": "leaf", "☀️": "sun",
};

/** Any stored value (Lucide name, legacy emoji, unknown) -> a valid icon name. */
export function toIconName(value: string | null | undefined): string {
  if (!value) return DEFAULT_ICON;
  if (ICON_SET[value]) return value;
  return EMOJI[value] ?? DEFAULT_ICON;
}

export function Icon({ name, ...props }: { name: string | null | undefined } & LucideProps) {
  const Cmp = ICON_SET[toIconName(name)];
  return <Cmp strokeWidth={2.5} aria-hidden {...props} />;
}
