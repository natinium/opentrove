/**
 * Maps the category `icon` keys stored in Postgres (laptop, car, …) to
 * Lucide components. Unknown keys fall back to a tag glyph.
 */
import {
  Armchair,
  Building2,
  Camera,
  Car,
  Laptop,
  type LucideIcon,
  Tag,
  Watch,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  laptop: Laptop,
  car: Car,
  "building-2": Building2,
  camera: Camera,
  watch: Watch,
  armchair: Armchair,
};

export function categoryIcon(icon: string): LucideIcon {
  return ICONS[icon] ?? Tag;
}
