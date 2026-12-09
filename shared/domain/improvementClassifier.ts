import type { ImprovementCategory } from '../../src/types/calculator';

export const IMPROVEMENT_CATEGORIES: readonly ImprovementCategory[] = [
  'kitchen_bath',
  'roof_exterior',
  'systems_mechanical',
  'flooring_interior',
  'addition_structural',
  'landscaping_outdoor',
  'other',
] as const;

export const ALLOWED_IMPROVEMENT_CATEGORIES: ReadonlySet<string> = new Set(
  IMPROVEMENT_CATEGORIES
);

const CATEGORY_RULES: ReadonlyArray<{
  category: Exclude<ImprovementCategory, 'other'>;
  pattern: RegExp;
}> = [
  {
    category: 'kitchen_bath',
    pattern: /kitchen|bath|cuisine|salle de bain|vanity|counter|cabinet|comptoir/,
  },
  {
    category: 'roof_exterior',
    pattern: /roof|siding|window|door|toit|fen[êe]tre|porte|ext[ée]rieur|gutter|goutti[èe]re/,
  },
  {
    category: 'systems_mechanical',
    pattern: /hvac|furnace|heat|pump|plumb|electr|thermopompe|chauffage|plomberie|panneau|chauffe-eau/,
  },
  {
    category: 'flooring_interior',
    pattern: /floor|paint|carpet|plancher|peinture|tile|c[ée]ramique|interior|int[ée]rieur/,
  },
  {
    category: 'addition_structural',
    pattern: /basement|addition|structur|sous-sol|agrandissement|garage|foundation|fondation/,
  },
  {
    category: 'landscaping_outdoor',
    pattern: /deck|patio|fence|landscap|yard|pool|cl[ôo]ture|terrasse|paysage|piscine|paving|asphalte/,
  },
];

/**
 * Bilingual (EN/FR) rule-based classifier mapping a renovation name or YNAB category
 * label to one of the canonical ClearBasis improvement categories.
 *
 * Shared single source of truth imported by both the Express server and React client.
 */
export function classifyImprovementCategory(label: string): ImprovementCategory {
  const lower = label.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(lower)) {
      return rule.category;
    }
  }
  return 'other';
}
