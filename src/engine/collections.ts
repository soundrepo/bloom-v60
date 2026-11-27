import type { Recipe } from '../types';

export type RecipeCollectionId =
  | 'barista-championship'
  | 'fruit-forward'
  | 'classic-balanced'
  | 'floral-clarity';

export interface RecipeCollection {
  id: RecipeCollectionId;
  title: string;
  shortTitle: string;
  tagline: string;
  profileCue: string;
  beanPairing: string;
  accentTone: 'terracotta' | 'berry' | 'espresso' | 'sage';
  matcher: (recipe: Recipe) => boolean;
}

export interface CollectionSummary {
  collection: RecipeCollection;
  recipeCount: number;
  avgBrewTimeSec: number;
  previewCreators: string[];
  matchingIds: string[];
}

export const RECIPE_COLLECTIONS: RecipeCollection[] = [
  {
    id: 'barista-championship',
    title: 'Barista Championship Favorites',
    shortTitle: 'Championship Favorites',
    tagline: 'World Brewers Cup & Barista Champion routines from the competition stage.',
    profileCue: 'World Stage · Source-Verified',
    beanPairing:
      'Best paired with high-elevation washed or honey specialty lots where precision extraction shines.',
    accentTone: 'espresso',
    matcher: (recipe) => recipe.categories.includes('Champion'),
  },
  {
    id: 'fruit-forward',
    title: 'Fruit-Forward',
    shortTitle: 'Fruit-Forward',
    tagline: 'Juicy acidity, vibrant berry & stone-fruit sweetness, and lively aromatics.',
    profileCue: 'Fruity · Bright · Juicy',
    beanPairing:
      'Ideal for natural or anaerobic Ethiopians, Kenyans, and light-roast fruit-forward single origins.',
    accentTone: 'berry',
    matcher: (recipe) => recipe.flavourProfile.includes('Fruity'),
  },
  {
    id: 'classic-balanced',
    title: 'Classic Balanced',
    shortTitle: 'Classic Balanced',
    tagline: 'Dependable, harmonious daily pours with smooth body and rounded sweetness.',
    profileCue: 'Balanced · Smooth · Clean',
    beanPairing:
      'Shines with washed Colombian, Guatemalan, and light-medium everyday filter roasts.',
    accentTone: 'terracotta',
    matcher: (recipe) => recipe.flavourProfile.includes('Balanced'),
  },
  {
    id: 'floral-clarity',
    title: 'Floral & Tea-Like',
    shortTitle: 'Floral & Tea-Like',
    tagline: 'Delicate jasmine & bergamot aromatics with crystalline clarity and a crisp finish.',
    profileCue: 'Floral · Clean · Delicate',
    beanPairing:
      'Tailored for Gesha, Pink Bourbon, and washed high-altitude florals roasted light.',
    accentTone: 'sage',
    matcher: (recipe) => recipe.flavourProfile.includes('Floral'),
  },
];

export function isRecipeCollectionId(
  value: string | null | undefined
): value is RecipeCollectionId {
  if (!value) return false;
  return RECIPE_COLLECTIONS.some((c) => c.id === value);
}

export function getCollectionById(
  id: RecipeCollectionId | null | undefined
): RecipeCollection | null {
  if (!id) return null;
  return RECIPE_COLLECTIONS.find((c) => c.id === id) ?? null;
}

export function matchesCollection(
  recipe: Recipe,
  collection: RecipeCollection | null
): boolean {
  if (!collection) return true;
  return collection.matcher(recipe);
}

export function getRecipesForCollection(
  recipes: Recipe[],
  collectionId: RecipeCollectionId
): Recipe[] {
  const collection = getCollectionById(collectionId);
  if (!collection) return recipes;
  return recipes.filter((recipe) => collection.matcher(recipe));
}

export function getCollectionsForRecipe(recipe: Recipe): RecipeCollection[] {
  return RECIPE_COLLECTIONS.filter((collection) => collection.matcher(recipe));
}

export function buildCollectionSummaries(recipes: Recipe[]): CollectionSummary[] {
  return RECIPE_COLLECTIONS.map((collection) => {
    const matching = recipes.filter((recipe) => collection.matcher(recipe));
    const avgBrewTimeSec =
      matching.length > 0
        ? Math.round(
            matching.reduce((sum, r) => sum + r.estimatedBrewTimeSec, 0) /
              matching.length
          )
        : 0;

    const seenCreators = new Set<string>();
    const previewCreators: string[] = [];
    for (const r of matching) {
      if (!seenCreators.has(r.creator)) {
        seenCreators.add(r.creator);
        previewCreators.push(r.creator);
      }
      if (previewCreators.length >= 3) break;
    }

    return {
      collection,
      recipeCount: matching.length,
      avgBrewTimeSec,
      previewCreators,
      matchingIds: matching.map((r) => r.id),
    };
  });
}
