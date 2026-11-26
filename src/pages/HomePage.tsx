import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Moon, Play, Sun } from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import { formatTimeMMSS } from '../engine/calculations';
import {
  RecipeIllustration,
  V60HeroIllustration,
} from '../components/illustrations/CoffeeIllustrations';

function getTimeGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const HomePage: React.FC = () => {
  const {
    recipes,
    preferences,
    toggleTheme,
    markLastUsedRecipe,
  } = useBloom();
  const navigate = useNavigate();

  const today = useMemo(() => new Date(), []);
  const formattedDate = useMemo(
    () =>
      today.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    [today]
  );

  const quickBrewRecipe = useMemo(() => {
    return (
      recipes.find((r) => r.id === preferences.lastUsedRecipeId) ?? recipes[0]
    );
  }, [recipes, preferences.lastUsedRecipeId]);

  const todaysRecipe = useMemo(() => {
    if (recipes.length === 0) return null;
    const dayIndex =
      (today.getFullYear() * 365 + today.getMonth() * 31 + today.getDate()) %
      recipes.length;
    const candidate = recipes[dayIndex];
    if (candidate.id === quickBrewRecipe?.id && recipes.length > 1) {
      return recipes[(dayIndex + 1) % recipes.length];
    }
    return candidate;
  }, [recipes, today, quickBrewRecipe]);

  const handleStartLiveBrew = (recipeId: string) => {
    markLastUsedRecipe(recipeId);
    navigate(`/brew/live/${recipeId}`);
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Minimal Greeting Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 lg:hidden mb-1">
            <img
              src="/icon.svg"
              alt="BLOOM emblem"
              className="w-7 h-7 rounded-lg shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[#30231D] dark:text-[#FFFBF5]">
              BLOOM
            </span>
          </div>
          <p className="text-xs font-medium text-[#8B7C70] dark:text-[#B7A99C]">
            {formattedDate}
          </p>
          <p className="text-base sm:text-lg font-semibold text-[#30231D] dark:text-[#FFFBF5] truncate">
            {getTimeGreeting(today)}
          </p>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
          className="lg:hidden min-h-[44px] min-w-[44px] rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 flex items-center justify-center text-[#30231D] dark:text-[#E9B96A] hover:border-[#C97852] transition-colors shrink-0"
        >
          {preferences.theme === 'dark' ? (
            <Sun className="w-5 h-5" />
          ) : (
            <Moon className="w-5 h-5" />
          )}
        </button>
      </header>

      {/* Calm Minimalist Hero */}
      <section className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 sm:p-10 lg:p-12 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 order-2 lg:order-1 space-y-5">
            <p className="text-xs font-semibold tracking-wide text-[#C97852]">
              Your Daily V60 Brewing Ritual
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-semibold leading-[1.12] text-[#30231D] dark:text-[#FFFBF5] [text-wrap:balance]">
              Your next perfect cup starts here.
            </h1>
            <p className="text-base text-[#8B7C70] dark:text-[#C5B4A5] max-w-md leading-relaxed">
              Slow down, grind fresh, and enjoy the ritual.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/brew')}
                className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold transition-colors shadow-sm flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Brewing
              </button>
              <Link
                to="/discover"
                className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#F5F0E7] dark:bg-[#2E2520] hover:bg-[#EAE1D3] dark:hover:bg-[#3A2F28] text-[#30231D] dark:text-[#FFFBF5] text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                Explore Recipes
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 order-1 lg:order-2 flex items-center justify-center">
            <V60HeroIllustration className="w-full max-w-[235px] sm:max-w-[265px] lg:max-w-[295px] h-auto" />
          </div>
        </div>
      </section>

      {/* Essential Two-Card Ritual Row: Quick Brew + Today's Pick */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {quickBrewRecipe && (
          <div className="rounded-3xl bg-[#30231D] dark:bg-[#241D19] text-[#FFFBF5] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[#E9B96A]">
                Quick Brew · Last used
              </p>
              <div className="mt-3 flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#FFFBF5]">
                    {quickBrewRecipe.name}
                  </h2>
                  <p className="text-sm text-[#D9CBBF] mt-1">
                    {quickBrewRecipe.creator}
                  </p>
                </div>
                <RecipeIllustration
                  style={quickBrewRecipe.illustrationStyle}
                  className="w-11 h-11 shrink-0"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-mono tabular-nums text-[#F5EFE6]/90">
                <span>{quickBrewRecipe.coffeeDoseGrams}g</span>
                <span aria-hidden="true">·</span>
                <span>{quickBrewRecipe.totalWaterGrams}ml</span>
                <span aria-hidden="true">·</span>
                <span>1:{quickBrewRecipe.ratio}</span>
                <span aria-hidden="true">·</span>
                <span>{formatTimeMMSS(quickBrewRecipe.estimatedBrewTimeSec)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleStartLiveBrew(quickBrewRecipe.id)}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#C97852] hover:bg-[#B86843] text-[#FFFBF5] text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Brew Now
            </button>
          </div>
        )}

        {todaysRecipe && (
          <div className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-6 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[#899783]">
                Today’s Ritual · {todaysRecipe.difficulty}
              </p>
              <div className="mt-3 flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
                    {todaysRecipe.name}
                  </h2>
                  <p className="text-sm text-[#8B7C70] dark:text-[#B7A99C] mt-1">
                    {todaysRecipe.creator}
                  </p>
                </div>
                <RecipeIllustration
                  style={todaysRecipe.illustrationStyle}
                  className="w-11 h-11 shrink-0"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-mono tabular-nums text-[#30231D] dark:text-[#F5EFE6]">
                <span>{todaysRecipe.coffeeDoseGrams}g</span>
                <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                <span>{todaysRecipe.totalWaterGrams}ml</span>
                <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                <span>1:{todaysRecipe.ratio}</span>
                <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                <span>{formatTimeMMSS(todaysRecipe.estimatedBrewTimeSec)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleStartLiveBrew(todaysRecipe.id)}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#30231D] dark:bg-[#2E2520] hover:opacity-90 text-[#FFFBF5] text-sm font-semibold transition whitespace-nowrap"
            >
              Try Today’s Recipe
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
