import React from 'react';
import { Award, Cherry, Coffee, Flower2, X } from 'lucide-react';
import { formatTimeMMSS } from '../../engine/calculations';
import type {
  CollectionSummary,
  RecipeCollection,
  RecipeCollectionId,
} from '../../engine/collections';

interface CollectionsShelfProps {
  summaries: CollectionSummary[];
  activeCollectionId: RecipeCollectionId | null;
  onSelectCollection: (id: RecipeCollectionId | null) => void;
}

const ACCENT_ICON_STYLES: Record<
  RecipeCollection['accentTone'],
  { idle: string; active: string }
> = {
  espresso: {
    idle: 'bg-[#30231D]/8 text-[#30231D] dark:bg-[#F5EFE6]/10 dark:text-[#FFFBF5]',
    active: 'bg-[#FFFBF5]/16 text-[#FFFBF5]',
  },
  berry: {
    idle: 'bg-[#C97852]/14 text-[#A95634] dark:bg-[#C97852]/20 dark:text-[#E59C77]',
    active: 'bg-[#FFFBF5]/16 text-[#FFFBF5]',
  },
  terracotta: {
    idle: 'bg-[#B78B59]/16 text-[#7D572B] dark:bg-[#B78B59]/20 dark:text-[#E0BE91]',
    active: 'bg-[#FFFBF5]/16 text-[#FFFBF5]',
  },
  sage: {
    idle: 'bg-[#899783]/18 text-[#4D5D47] dark:bg-[#899783]/22 dark:text-[#B9C7B2]',
    active: 'bg-[#FFFBF5]/16 text-[#FFFBF5]',
  },
};

function renderCollectionIcon(id: RecipeCollectionId) {
  switch (id) {
    case 'barista-championship':
      return <Award className="w-4 h-4" aria-hidden="true" />;
    case 'fruit-forward':
      return <Cherry className="w-4 h-4" aria-hidden="true" />;
    case 'classic-balanced':
      return <Coffee className="w-4 h-4" aria-hidden="true" />;
    case 'floral-clarity':
      return <Flower2 className="w-4 h-4" aria-hidden="true" />;
  }
}

export const CollectionsShelf: React.FC<CollectionsShelfProps> = ({
  summaries,
  activeCollectionId,
  onSelectCollection,
}) => {
  const activeSummary =
    summaries.find((s) => s.collection.id === activeCollectionId) ?? null;

  return (
    <section
      aria-labelledby="collections-heading"
      data-testid="discover-collections"
      className="space-y-3"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2
            id="collections-heading"
            className="font-display text-xl sm:text-2xl font-semibold text-[#30231D] dark:text-[#FFFBF5]"
          >
            Collections
          </h2>
          <p className="text-xs sm:text-sm text-[#8B7C70] dark:text-[#A39386]">
            Browse by cup profile or competition pedigree.
          </p>
        </div>

        {activeCollectionId && (
          <button
            type="button"
            onClick={() => onSelectCollection(null)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#C97852] hover:bg-[#C97852]/10 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            All collections
          </button>
        )}
      </div>

      {/* Horizontal snap rail on mobile; balanced 2x2 / 4-column grid on larger viewports */}
      <div
        role="group"
        aria-label="Curated recipe collections"
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:overflow-visible"
      >
        {summaries.map(({ collection, recipeCount, avgBrewTimeSec, previewCreators }) => {
          const isActive = activeCollectionId === collection.id;
          const iconColors = ACCENT_ICON_STYLES[collection.accentTone];

          return (
            <button
              key={collection.id}
              type="button"
              data-testid={`collection-card-${collection.id}`}
              aria-pressed={isActive}
              onClick={() =>
                onSelectCollection(isActive ? null : collection.id)
              }
              className={`snap-start shrink-0 w-[264px] sm:w-auto text-left rounded-3xl p-4 sm:p-5 border transition-colors flex flex-col justify-between gap-3 min-h-[148px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C97852] ${
                isActive
                  ? 'bg-[#30231D] dark:bg-[#C97852] border-[#30231D] dark:border-[#C97852] text-[#FFFBF5]'
                  : 'bg-[#FFFBF5] dark:bg-[#241D19] border-[#30231D]/10 dark:border-[#F5EFE6]/10 text-[#30231D] dark:text-[#FFFBF5] hover:border-[#C97852]/60'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isActive ? iconColors.active : iconColors.idle
                    }`}
                  >
                    {renderCollectionIcon(collection.id)}
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isActive
                        ? 'text-[#FFFBF5]/85'
                        : 'text-[#8B7C70] dark:text-[#A39386]'
                    }`}
                  >
                    {recipeCount} {recipeCount === 1 ? 'recipe' : 'recipes'}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-base sm:text-lg font-semibold leading-snug text-balance">
                    {collection.title}
                  </h3>
                  <p
                    className={`mt-1 text-xs leading-relaxed line-clamp-2 ${
                      isActive
                        ? 'text-[#FFFBF5]/85'
                        : 'text-[#6D5D53] dark:text-[#C5B4A5]'
                    }`}
                  >
                    {collection.tagline}
                  </p>
                </div>
              </div>

              <div
                className={`pt-2.5 border-t flex items-center justify-between gap-2 text-[11px] ${
                  isActive
                    ? 'border-[#FFFBF5]/15 text-[#FFFBF5]/80'
                    : 'border-[#30231D]/8 dark:border-[#F5EFE6]/8 text-[#8B7C70] dark:text-[#A39386]'
                }`}
              >
                <span className="truncate">
                  {previewCreators.length > 0
                    ? previewCreators.slice(0, 2).join(', ')
                    : collection.profileCue}
                </span>
                {avgBrewTimeSec > 0 && (
                  <span className="font-mono tabular-nums shrink-0">
                    ~{formatTimeMMSS(avgBrewTimeSec)}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active collection editorial context bar */}
      {activeSummary && (
        <div
          data-testid="active-collection-banner"
          className="rounded-2xl bg-[#F5F0E7] dark:bg-[#2A221D] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8B7C70] dark:text-[#A39386]">
              <span className="font-semibold text-[#C97852]">
                {activeSummary.collection.title}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeSummary.collection.profileCue}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeSummary.recipeCount}{' '}
                {activeSummary.recipeCount === 1 ? 'method' : 'methods'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#574941] dark:text-[#D1C2B4] leading-relaxed">
              {activeSummary.collection.beanPairing}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectCollection(null)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold text-[#30231D] dark:text-[#FFFBF5] hover:border-[#C97852] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            View all methods
          </button>
        </div>
      )}
    </section>
  );
};
