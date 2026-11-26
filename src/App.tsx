import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BloomProvider } from './context/BloomContext';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/HomePage';
import { DiscoverPage } from './pages/DiscoverPage';
import { BrewSetupPage } from './pages/BrewSetupPage';
import { LiveBrewPage } from './pages/LiveBrewPage';
import { RecipeBuilderPage } from './pages/RecipeBuilderPage';
import { JournalPage } from './pages/JournalPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { BrewCoachPage } from './pages/BrewCoachPage';
import { FavoritesPage } from './pages/FavoritesPage';

export default function App() {
  return (
    <BloomProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/brew" element={<BrewSetupPage />} />
            <Route path="/brew/live/:recipeId" element={<LiveBrewPage />} />
            <Route path="/builder" element={<RecipeBuilderPage />} />
            <Route path="/builder/:recipeId" element={<RecipeBuilderPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/calculator" element={<CalculatorPage />} />
            <Route path="/coach" element={<BrewCoachPage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </BloomProvider>
  );
}
