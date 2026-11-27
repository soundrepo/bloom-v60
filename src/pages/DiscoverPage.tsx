import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  GitCompare,
  Heart,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import {
  formatTemperature,
  formatTimeMMSS,
  scaleRecipe,
} from '../engine/calculations';
import {
  buildCollectionSummaries,
  getCollectionById,
  isRecipeCollectionId,
  matchesCollection,
  type RecipeCollectionId,
} from '../engine/collections';
import { CollectionsShelf } from '../components/discover/CollectionsShelf';
import { RecipeIllustration } from '../components/illustrations/CoffeeIllustrations';
import type { Recipe, RecipeCategory } from '../types';

const FILTER_OPTIONS: Array<'All' | 'Favourites' | 'My Recipes' | RecipeCategory> = [
  'All',
  'Champion',
  'Favourites',
  'My Recipes',
  'Beginner',
  'Intermediate',
  'Advanced',
  'Single-pour',
  'Multi-pour',
  'Pulse pouring',
  'Bloom-focused',
  'Experimental',
];

type SortKey = 'recommended' | 'time-asc' | 'dose-asc' | 'difficulty';

const DIFFICULTY_RANK: Record<Recipe['difficulty'], number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
};

export const DiscoverPage: React.FC = () => {
  const {
    recipes,
    preferences,
    coffeeConfig,
    toggleFavoriteRecipe,
    duplicateRecipe,
    deleteRecipe,
    markLastUsedRecipe,
  } = useBloom();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<(typeof FILTER_OPTIONS)[number]>('All');
  const [sortBy, setSortBy] = useState<SortKey>('recommended');
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const rawCollectionParam = searchParams.get('collection');
  const activeCollectionId: RecipeCollectionId | null = isRecipeCollectionId(
    rawCollectionParam
  )
    ? rawCollectionParam
    : null;
  const activeCollection = useMemo(
    () => getCollectionById(activeCollectionId),
    [activeCollectionId]
  );

  const collectionSummaries = useMemo(
    () => buildCollectionSummaries(recipes),
    [recipes]
  );

  const handleSelectCollection = (nextId: RecipeCollectionId | null) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextId) {
      nextParams.set('collection', nextId);
      setCategory('All');
    } else {
      nextParams.delete('collection');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = recipes.filter((r) => {
      if (!matchesCollection(r, activeCollection)) return false;
      if (category === 'Favourites' && !r.isFavorite) return false;
      if (category === 'My Recipes' && r.provenance !== 'user-created') return false;
      if (
        category !== 'All' &&
        category !== 'Favourites' &&
        category !== 'My Recipes' &&
        !r.categories.includes(category)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.creator.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.flavourProfile.some((f) => f.toLowerCase().includes(q)) ||
        r.categories.some((c) => c.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'time-asc') {
        return a.estimatedBrewTimeSec - b.estimatedBrewTimeSec;
      }
      if (sortBy === 'dose-asc') {
        return a.coffeeDoseGrams - b.coffeeDoseGrams;
      }
      if (sortBy === 'difficulty') {
        return DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty];
      }
      // Recommended: user-created & favourites bubble gently while keeping authentic order
      return Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
    });
  }, [recipes, activeCollection, search, category, sortBy]);

  const verifiedRecipes = useMemo(
    () => filteredRecipes.filter((r) => r.provenance !== 'user-created'),
    [filteredRecipes]
  );
  const customRecipes = useMemo(
    () => filteredRecipes.filter((r) => r.provenance === 'user-created'),
    [filteredRecipes]
  );

  const compareRecipes = useMemo(
    () => recipes.filter((r) => compareIds.includes(r.id)),
    [recipes, compareIds]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleDuplicate = async (recipe: Recipe) => {
    const copy = await duplicateRecipe(recipe);
    setStatusMessage(`Duplicated "${recipe.name}" to your custom recipes.`);
    setTimeout(() => setStatusMessage(null), 3500);
    setSelectedRecipe(copy);
  };

  const handleDeleteCustom = async (recipe: Recipe) => {
    await deleteRecipe(recipe.id);
    setCompareIds((prev) => prev.filter((id) => id !== recipe.id));
    if (selectedRecipe?.id === recipe.id) {
      setSelectedRecipe(null);
    }
    setStatusMessage(`Deleted "${recipe.name}".`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const startBrewing = (recipe: Recipe, useConfiguredDose = false) => {
    markLastUsedRecipe(recipe.id);
    if (useConfiguredDose) {
      navigate(`/brew/live/${recipe.id}?dose=${coffeeConfig.coffeeDoseGrams}`);
    } else {
      navigate(`/brew/live/${recipe.id}`);
    }
  };

  const renderRecipeCard = (recipe: Recipe) => {
    const isComparing = compareIds.includes(recipe.id);
    const provenanceLabel =
      recipe.provenance === 'source-verified'
        ? 'Source-verified method'
        : recipe.provenance === 'starting-guide'
        ? 'Editable starting guide'
        : 'Custom recipe';

    return (
      <article
        key={recipe.id}
        className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[#C97852]/50"
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#8B7C70] dark:text-[#A39386] truncate">
                {recipe.creator}
                {recipe.versionLabel ? ` · ${recipe.versionLabel}` : ''}
              </p>
              <button
                type="button"
                onClick={() => setSelectedRecipe(recipe)}
                className="mt-1 text-left font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5] hover:text-[#C97852] transition-colors"
              >
                {recipe.name}
              </button>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => toggleFavoriteRecipe(recipe.id)}
                aria-label={
                  recipe.isFavorite
                    ? `Remove ${recipe.name} from favourites`
                    : `Save ${recipe.name} to favourites`
                }
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520] transition-colors"
              >
                <Heart
                  className={`w-4 h-4 ${
                    recipe.isFavorite
                      ? 'fill-[#C97852] text-[#C97852]'
                      : 'text-[#8B7C70]'
                  }`}
                />
              </button>
              <RecipeIllustration
                style={recipe.illustrationStyle}
                className="w-11 h-11 shrink-0"
              />
            </div>
          </div>

          <p className="mt-2.5 text-sm text-[#6D5D53] dark:text-[#C5B4A5] leading-relaxed">
            {recipe.description}
          </p>

          {/* Clean unboxed metrics with tabular figures */}
          <div className="mt-4 pt-3.5 border-t border-[#30231D]/8 dark:border-[#F5EFE6]/8 grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-[#8B7C70] dark:text-[#A39386] block">
                Dose / Water
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#30231D] dark:text-[#FFFBF5]">
                {recipe.coffeeDoseGrams}g / {recipe.totalWaterGrams}g
              </span>
            </div>
            <div>
              <span className="text-[#8B7C70] dark:text-[#A39386] block">
                Ratio · Temp
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#30231D] dark:text-[#FFFBF5]">
                1:{recipe.ratio} ·{' '}
                {formatTemperature(recipe.waterTempC, preferences.temperatureUnit)}
              </span>
            </div>
            <div>
              <span className="text-[#8B7C70] dark:text-[#A39386] block">
                Time · Grind
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#30231D] dark:text-[#FFFBF5]">
                {formatTimeMMSS(recipe.estimatedBrewTimeSec)} · {recipe.grindSize}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8B7C70] dark:text-[#A39386]">
            <span className="font-medium text-[#899783]">{provenanceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{recipe.difficulty}</span>
            <span aria-hidden="true">·</span>
            <span>{recipe.flavourProfile.join(', ')}</span>
          </div>

          {recipe.sourceUrl && (
            <a
              href={recipe.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#C97852] hover:underline"
            >
              <span>{recipe.sourceLabel || 'Original source'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => startBrewing(recipe)}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5] text-sm font-semibold hover:opacity-90 transition flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Brew
          </button>
          <button
            type="button"
            onClick={() => setSelectedRecipe(recipe)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-[#30231D] dark:text-[#FFFBF5] text-xs font-semibold hover:bg-[#EAE1D3] dark:hover:bg-[#3A2F28] transition whitespace-nowrap"
          >
            Steps
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(recipe.id)}
            aria-pressed={isComparing}
            aria-label={
              isComparing
                ? `Remove ${recipe.name} from comparison`
                : `Add ${recipe.name} to comparison`
            }
            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition whitespace-nowrap inline-flex items-center gap-1 ${
              isComparing
                ? 'border-[#C97852] bg-[#C97852]/12 text-[#C97852]'
                : 'border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-[#8B7C70] hover:border-[#C97852]'
            }`}
          >
            {isComparing ? <Check className="w-3.5 h-3.5" /> : <GitCompare className="w-3.5 h-3.5" />}
            Compare
          </button>
          <button
            type="button"
            onClick={() => navigate(`/builder/${recipe.id}`)}
            aria-label={`Customize ${recipe.name}`}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#30231D]/12 dark:border-[#F5EFE6]/12 flex items-center justify-center text-[#6D5D53] dark:text-[#C5B4A5] hover:border-[#C97852] transition"
            title="Customize in builder"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDuplicate(recipe)}
            aria-label={`Duplicate ${recipe.name}`}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#30231D]/12 dark:border-[#F5EFE6]/12 flex items-center justify-center text-[#6D5D53] dark:text-[#C5B4A5] hover:border-[#C97852] transition"
            title="Duplicate recipe"
          >
            <Copy className="w-4 h-4" />
          </button>
          {recipe.provenance === 'user-created' && (
            <button
              type="button"
              onClick={() => handleDeleteCustom(recipe)}
              aria-label={`Delete custom recipe ${recipe.name}`}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-red-500/20 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-500/10 transition"
              title="Delete custom recipe"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Create Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
            Discover V60 Recipes
          </h1>
          <p className="mt-1 text-sm text-[#8B7C70] dark:text-[#B7A99C]">
            Source-verified champion methods kept distinct from editable guides and your own creations.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {compareIds.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowCompareModal(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#C97852] bg-[#C97852]/10 text-[#C97852] text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2"
            >
              <GitCompare className="w-4 h-4" />
              Compare ({compareIds.length})
            </button>
          )}
          <Link
            to="/builder"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold transition whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Create Recipe
          </Link>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-2xl bg-[#899783]/15 border border-[#899783]/30 px-4 py-3 text-sm font-medium text-[#30231D] dark:text-[#FFFBF5]"
        >
          {statusMessage}
        </div>
      )}

      {/* Curated Profile Collections */}
      <CollectionsShelf
        summaries={collectionSummaries}
        activeCollectionId={activeCollectionId}
        onSelectCollection={handleSelectCollection}
      />

      {/* Search & Sort Controls */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8B7C70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="recipe-search" className="sr-only">
            Search recipes by name, creator, or flavour
          </label>
          <input
            id="recipe-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by method, creator, or flavour (e.g. Hoffmann, 4:6, floral)..."
            className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-sm text-[#30231D] dark:text-[#FFFBF5] placeholder:text-[#8B7C70] focus:outline-none focus:border-[#C97852]"
          />
        </div>

        <div className="sm:w-52">
          <label htmlFor="recipe-sort" className="sr-only">
            Sort recipes
          </label>
          <select
            id="recipe-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-sm text-[#30231D] dark:text-[#FFFBF5] focus:outline-none focus:border-[#C97852]"
          >
            <option value="recommended">Sort: Featured</option>
            <option value="time-asc">Sort: Shortest brew time</option>
            <option value="dose-asc">Sort: Smallest dose</option>
            <option value="difficulty">Sort: Beginner first</option>
          </select>
        </div>
      </div>

      {/* Category Interactive Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter recipes by category"
        className="flex items-center gap-2 overflow-x-auto md:flex-wrap md:overflow-visible pb-1 -mx-1 px-1"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = category === opt;
          return (
            <button
              key={opt}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(opt)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#30231D] text-[#FFFBF5] dark:bg-[#C97852] dark:text-[#FFFBF5]'
                  : 'bg-[#FFFBF5] dark:bg-[#241D19] text-[#6D5D53] dark:text-[#C5B4A5] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 hover:border-[#C97852]'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredRecipes.length === 0 ? (
        <div className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-10 text-center space-y-3">
          <p className="font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
            No matching recipes found
          </p>
          <p className="text-sm text-[#8B7C70] dark:text-[#B7A99C]">
            Try clearing your search or create your own custom V60 pour schedule.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('All');
                handleSelectCollection(null);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm font-semibold"
            >
              Reset filters
            </button>
            <Link
              to="/builder"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#C97852] text-[#FFFBF5] text-sm font-semibold inline-flex items-center"
            >
              Build Custom Recipe
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* User-created recipes section */}
          {customRecipes.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                  Your Custom Recipes
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#8B7C70]">
                  {customRecipes.length} saved locally
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {customRecipes.map(renderRecipeCard)}
              </div>
            </section>
          )}

          {/* Published & Starting Guide V60 Methods */}
          {verifiedRecipes.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                  {activeCollection
                    ? activeCollection.title
                    : 'Published V60 Methods'}
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#8B7C70]">
                  {verifiedRecipes.length}{' '}
                  {verifiedRecipes.length === 1 ? 'method' : 'methods'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {verifiedRecipes.map(renderRecipeCard)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Recipe Detail Modal / Bottom Sheet */}
      {selectedRecipe && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recipe-detail-title"
        >
          <div className="w-full sm:max-w-2xl max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#C97852]">
                  {selectedRecipe.creator}
                  {selectedRecipe.versionLabel
                    ? ` · ${selectedRecipe.versionLabel}`
                    : ''}
                </p>
                <h2
                  id="recipe-detail-title"
                  className="font-display text-2xl font-semibold text-[#30231D] dark:text-[#FFFBF5] mt-0.5"
                >
                  {selectedRecipe.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecipe(null)}
                aria-label="Close recipe details"
                className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#8B7C70] hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#6D5D53] dark:text-[#C5B4A5] leading-relaxed">
              {selectedRecipe.description}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-[#F5F0E7] dark:bg-[#2E2520] p-4 text-xs">
              <div>
                <span className="text-[#8B7C70] block">Coffee / Water</span>
                <span className="font-mono font-semibold tabular-nums text-sm">
                  {selectedRecipe.coffeeDoseGrams}g / {selectedRecipe.totalWaterGrams}g
                </span>
              </div>
              <div>
                <span className="text-[#8B7C70] block">Ratio</span>
                <span className="font-mono font-semibold tabular-nums text-sm">
                  1:{selectedRecipe.ratio}
                </span>
              </div>
              <div>
                <span className="text-[#8B7C70] block">Water Temp</span>
                <span className="font-mono font-semibold tabular-nums text-sm">
                  {formatTemperature(
                    selectedRecipe.waterTempC,
                    preferences.temperatureUnit
                  )}
                </span>
              </div>
              <div>
                <span className="text-[#8B7C70] block">Grind</span>
                <span className="font-semibold text-sm">
                  {selectedRecipe.grindSize}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#6D5D53] dark:text-[#C5B4A5]">
              <strong>Grind notes:</strong> {selectedRecipe.grindNotes}
            </p>

            {/* Pouring Timeline */}
            <div className="space-y-2.5">
              <h3 className="font-display text-lg font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                Pouring Schedule
              </h3>
              <ol className="divide-y divide-[#30231D]/8 dark:divide-[#F5EFE6]/8">
                {selectedRecipe.steps.map((step) => (
                  <li key={step.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-mono tabular-nums text-[#C97852]">
                        {formatTimeMMSS(step.startTimeSec)}
                        {step.durationSec > 0
                          ? ` → ${formatTimeMMSS(step.startTimeSec + step.durationSec)}`
                          : ''}
                      </p>
                      <p className="text-sm font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                        {step.title}
                      </p>
                      <p className="text-xs text-[#6D5D53] dark:text-[#C5B4A5] mt-0.5 leading-relaxed">
                        {step.instruction}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      {step.waterToAddGrams > 0 && (
                        <p className="text-xs font-semibold text-[#C97852]">
                          +{step.waterToAddGrams}g
                        </p>
                      )}
                      <p className="text-xs text-[#8B7C70]">
                        Total {step.cumulativeTargetGrams}g
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {selectedRecipe.sourceUrl && (
              <p className="text-xs text-[#8B7C70]">
                Source:{' '}
                <a
                  href={selectedRecipe.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C97852] underline inline-flex items-center gap-1"
                >
                  {selectedRecipe.sourceLabel || selectedRecipe.sourceUrl}
                  <ExternalLink className="w-3 h-3" />
                </a>
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => startBrewing(selectedRecipe)}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Brewing ({selectedRecipe.coffeeDoseGrams}g)
              </button>
              {coffeeConfig.coffeeDoseGrams !== selectedRecipe.coffeeDoseGrams && (
                <button
                  type="button"
                  onClick={() => startBrewing(selectedRecipe, true)}
                  className="min-h-[48px] px-4 rounded-2xl bg-[#30231D] dark:bg-[#2E2520] text-[#FFFBF5] text-sm font-semibold whitespace-nowrap"
                >
                  Scale to {coffeeConfig.coffeeDoseGrams}g (
                  {
                    scaleRecipe(selectedRecipe, coffeeConfig.coffeeDoseGrams)
                      .totalWaterGrams
                  }
                  g)
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate(`/builder/${selectedRecipe.id}`)}
                className="min-h-[48px] px-4 rounded-2xl border border-[#30231D]/15 dark:border-[#F5EFE6]/15 text-sm font-semibold whitespace-nowrap"
              >
                Customize
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recipe Compare Modal */}
      {showCompareModal && compareRecipes.length >= 2 && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compare-recipes-title"
        >
          <div className="w-full sm:max-w-4xl max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] p-6 space-y-5 border border-[#30231D]/10 dark:border-[#F5EFE6]/10">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="compare-recipes-title"
                className="font-display text-2xl font-semibold text-[#30231D] dark:text-[#FFFBF5]"
              >
                Compare V60 Methods
              </h2>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                aria-label="Close comparison"
                className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#8B7C70]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#30231D]/10 dark:border-[#F5EFE6]/10">
                    <th className="py-3 pr-4 text-xs font-semibold text-[#8B7C70]">
                      Attribute
                    </th>
                    {compareRecipes.map((r) => (
                      <th key={r.id} className="py-3 px-3 font-display text-base font-semibold">
                        {r.name}
                        <span className="block font-sans text-xs font-normal text-[#8B7C70]">
                          {r.creator}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#30231D]/8 dark:divide-[#F5EFE6]/8 tabular-nums">
                  <tr>
                    <td className="py-2.5 pr-4 text-xs text-[#8B7C70]">Dose / Water</td>
                    {compareRecipes.map((r) => (
                      <td key={r.id} className="py-2.5 px-3 font-mono">
                        {r.coffeeDoseGrams}g / {r.totalWaterGrams}g
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-xs text-[#8B7C70]">Ratio</td>
                    {compareRecipes.map((r) => (
                      <td key={r.id} className="py-2.5 px-3 font-mono">
                        1:{r.ratio}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-xs text-[#8B7C70]">Temperature</td>
                    {compareRecipes.map((r) => (
                      <td key={r.id} className="py-2.5 px-3 font-mono">
                        {formatTemperature(r.waterTempC, preferences.temperatureUnit)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-xs text-[#8B7C70]">Grind</td>
                    {compareRecipes.map((r) => (
                      <td key={r.id} className="py-2.5 px-3">{r.grindSize}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-xs text-[#8B7C70]">Est. Time</td>
                    {compareRecipes.map((r) => (
                      <td key={r.id} className="py-2.5 px-3 font-mono">
                        {formatTimeMMSS(r.estimatedBrewTimeSec)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-xs text-[#8B7C70]">Pour Steps</td>
                    {compareRecipes.map((r) => (
                      <td key={r.id} className="py-2.5 px-3 font-mono">
                        {r.steps.filter((s) => s.waterToAddGrams > 0).length} pours
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-xs text-[#8B7C70]">Flavour Profile</td>
                    {compareRecipes.map((r) => (
                      <td key={r.id} className="py-2.5 px-3 text-xs">
                        {r.flavourProfile.join(', ')}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setCompareIds([]);
                  setShowCompareModal(false);
                }}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-[#8B7C70]"
              >
                Clear selection
              </button>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="min-h-[44px] px-5 rounded-xl bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5] text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
