import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, Heart, Pencil, Play } from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import {
  formatTemperature,
  formatTimeMMSS,
} from '../engine/calculations';
import { RecipeIllustration } from '../components/illustrations/CoffeeIllustrations';

export const FavoritesPage: React.FC = () => {
  const {
    recipes,
    preferences,
    toggleFavoriteRecipe,
    markLastUsedRecipe,
  } = useBloom();
  const navigate = useNavigate();

  const favoriteRecipes = useMemo(
    () => recipes.filter((r) => r.isFavorite),
    [recipes]
  );

  const handleStartBrew = (recipeId: string) => {
    markLastUsedRecipe(recipeId);
    navigate(`/brew/live/${recipeId}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
            Favourite Recipes
          </h1>
          <p className="mt-1 text-sm text-[#8B7C70] dark:text-[#B7A99C]">
            Your saved go-to V60 methods, ready for a one-tap pour.
          </p>
        </div>

        <Link
          to="/discover"
          className="min-h-[42px] px-4 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold text-[#30231D] dark:text-[#FFFBF5] hover:border-[#C97852] transition inline-flex items-center justify-center whitespace-nowrap self-start sm:self-auto"
        >
          Browse All Recipes
        </Link>
      </div>

      {favoriteRecipes.length === 0 ? (
        <div className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#C97852]/12 text-[#C97852] flex items-center justify-center mx-auto">
            <Heart className="w-6 h-6" />
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
            No favourite recipes yet
          </h2>
          <p className="text-sm text-[#8B7C70] dark:text-[#B7A99C] max-w-sm mx-auto">
            Tap the heart on any V60 method in Discover to keep your favourite brews right here.
          </p>
          <div className="pt-2">
            <Link
              to="/discover"
              className="inline-flex items-center justify-center min-h-[46px] px-5 rounded-2xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold transition"
            >
              Explore V60 Recipes
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {favoriteRecipes.map((recipe) => (
            <article
              key={recipe.id}
              className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-[#8B7C70] dark:text-[#A39386] truncate">
                      {recipe.creator}
                      {recipe.versionLabel ? ` · ${recipe.versionLabel}` : ''}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                      {recipe.name}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavoriteRecipe(recipe.id)}
                      aria-label={`Remove ${recipe.name} from favourites`}
                      className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-[#F5F0E7] dark:hover:bg-[#2E2520] transition-colors"
                    >
                      <Heart className="w-4 h-4 fill-[#C97852] text-[#C97852]" />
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

                <div className="mt-4 pt-3.5 border-t border-[#30231D]/8 dark:border-[#F5EFE6]/8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#30231D] dark:text-[#F5EFE6]">
                  <span>{recipe.coffeeDoseGrams}g / {recipe.totalWaterGrams}ml</span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>1:{recipe.ratio}</span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>
                    {formatTemperature(recipe.waterTempC, preferences.temperatureUnit)}
                  </span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>{formatTimeMMSS(recipe.estimatedBrewTimeSec)}</span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>{recipe.grindSize}</span>
                </div>

                {recipe.sourceUrl && (
                  <a
                    href={recipe.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#C97852] hover:underline"
                  >
                    <span>{recipe.sourceLabel || 'Original source'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleStartBrew(recipe.id)}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#30231D] dark:bg-[#C97852] text-[#FFFBF5] text-sm font-semibold hover:opacity-90 transition flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Brewing
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/builder/${recipe.id}`)}
                  aria-label={`Customize ${recipe.name}`}
                  className="min-h-[46px] px-3.5 rounded-xl border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold text-[#6D5D53] dark:text-[#C5B4A5] hover:border-[#C97852] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Customize
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
