import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  GitCompare,
  Pencil,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useBloom } from '../context/BloomContext';
import {
  exportJournalToCsv,
  formatTemperature,
  formatTimeMMSS,
} from '../engine/calculations';
import type { BrewSessionLog, Recipe, RoastLevel } from '../types';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const JournalPage: React.FC = () => {
  const {
    journalLogs,
    analytics,
    recipes,
    preferences,
    saveJournalLog,
    deleteJournalLog,
    saveRecipe,
  } = useBloom();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [minRating, setMinRating] = useState<number>(0);
  const [roastFilter, setRoastFilter] = useState<'All' | RoastLevel>('All');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [editingLog, setEditingLog] = useState<BrewSessionLog | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return journalLogs.filter((log) => {
      if (minRating > 0 && log.rating < minRating) return false;
      if (roastFilter !== 'All' && log.roast !== roastFilter) return false;
      if (!q) return true;
      return (
        log.recipeName.toLowerCase().includes(q) ||
        log.coffeeProfileName.toLowerCase().includes(q) ||
        log.coffeeBrand.toLowerCase().includes(q) ||
        log.origin.toLowerCase().includes(q) ||
        log.flavourNotes.toLowerCase().includes(q) ||
        log.personalNotes.toLowerCase().includes(q)
      );
    });
  }, [journalLogs, search, minRating, roastFilter]);

  const compareLogs = useMemo(
    () => journalLogs.filter((l) => compareIds.includes(l.id)),
    [journalLogs, compareIds]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleDuplicateAsRecipe = async (log: BrewSessionLog) => {
    const base = recipes.find((r) => r.id === log.recipeId) ?? recipes[0];
    const nowIso = new Date().toISOString();
    const customRecipe: Recipe = {
      ...base,
      id: `custom-from-log-${Date.now()}`,
      name: `${log.recipeName} (${log.coffeeProfileName})`,
      creator: preferences.name || 'You',
      versionLabel: 'From Journal',
      provenance: 'user-created',
      coffeeDoseGrams: log.doseGrams,
      totalWaterGrams: log.waterGrams,
      ratio: log.ratio,
      waterTempC: log.waterTempC,
      grindSize: log.grindSize,
      grindNotes: `${log.grinderBrand} ${log.grinderSetting}`.trim(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await saveRecipe(customRecipe);
    setStatusMessage(`Saved "${customRecipe.name}" to your custom recipes.`);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLog) return;
    await saveJournalLog(editingLog);
    setEditingLog(null);
    setStatusMessage('Journal entry updated.');
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleDelete = async (log: BrewSessionLog) => {
    await deleteJournalLog(log.id);
    setCompareIds((prev) => prev.filter((id) => id !== log.id));
    setStatusMessage(`Deleted brew record for "${log.coffeeProfileName}".`);
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleExportCsv = () => {
    const csv = exportJournalToCsv(journalLogs);
    triggerDownload(csv, 'bloom-v60-journal.csv', 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(journalLogs, null, 2);
    triggerDownload(json, 'bloom-v60-journal.json', 'application/json');
  };

  return (
    <div className="space-y-6">
      {/* Header & Export */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#30231D] dark:text-[#FFFBF5]">
            Brewing Journal
          </h1>
          <p className="mt-1 text-sm text-[#8B7C70] dark:text-[#B7A99C]">
            Every cup saved locally in IndexedDB—track extraction patterns, compare brews, and export anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {compareIds.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowCompare(true)}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#C97852] bg-[#C97852]/10 text-[#C97852] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <GitCompare className="w-4 h-4" />
              Compare ({compareIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={journalLogs.length === 0}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#C97852] disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-[#C97852]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={journalLogs.length === 0}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#C97852] disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-[#899783]" />
            Export JSON
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-2xl bg-[#899783]/15 border border-[#899783]/30 px-4 py-3 text-sm font-medium"
        >
          {statusMessage}
        </div>
      )}

      {/* Visual Analytics Strip */}
      <section aria-label="Brewing analytics" className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-4">
          <p className="text-xs text-[#8B7C70]">Total brews</p>
          <p
            data-testid="journal-total-brews"
            className="mt-1 font-mono text-2xl font-semibold tabular-nums"
          >
            {analytics.totalBrews}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-4">
          <p className="text-xs text-[#8B7C70]">Average rating</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#E9B96A]">
            {analytics.averageRating ? `${analytics.averageRating}/5` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-4">
          <p className="text-xs text-[#8B7C70]">Consistency</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#899783]">
            {analytics.consistencyScore ? `${analytics.consistencyScore}%` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-4">
          <p className="text-xs text-[#8B7C70]">Brewing streak</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#C97852]">
            {analytics.currentStreakDays}d
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-4">
          <p className="text-xs text-[#8B7C70]">Favourite recipe</p>
          <p className="mt-1 font-display text-base font-semibold truncate">
            {analytics.favouriteRecipeName ?? '—'}
          </p>
        </div>
      </section>

      {/* Search & Filter Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8B7C70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="journal-search" className="sr-only">
            Search journal logs
          </label>
          <input
            id="journal-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search beans, origin, recipe, or tasting notes..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-sm focus:outline-none focus:border-[#C97852]"
          />
        </div>

        <select
          aria-label="Filter by minimum rating"
          value={minRating}
          onChange={(e) => setMinRating(Number(e.target.value))}
          className="min-h-[44px] px-3.5 rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-sm"
        >
          <option value={0}>All ratings</option>
          <option value={4}>4+ stars</option>
          <option value={5}>5 stars only</option>
        </select>

        <select
          aria-label="Filter by roast level"
          value={roastFilter}
          onChange={(e) => setRoastFilter(e.target.value as 'All' | RoastLevel)}
          className="min-h-[44px] px-3.5 rounded-2xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-sm"
        >
          <option value="All">All roasts</option>
          <option value="Light">Light</option>
          <option value="Light-medium">Light-medium</option>
          <option value="Medium">Medium</option>
          <option value="Medium-dark">Medium-dark</option>
          <option value="Dark">Dark</option>
        </select>
      </div>

      {/* Journal Entries List */}
      {filteredLogs.length === 0 ? (
        <div className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-10 text-center space-y-3">
          <p className="font-display text-xl font-semibold">No brew records yet</p>
          <p className="text-sm text-[#8B7C70]">
            Complete a V60 brew session and save your tasting notes to build your coffee log.
          </p>
          <button
            type="button"
            onClick={() => navigate('/brew')}
            className="min-h-[44px] px-5 rounded-xl bg-[#C97852] text-[#FFFBF5] text-sm font-semibold"
          >
            Start a Brew
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLogs.map((log) => {
            const comparing = compareIds.includes(log.id);
            const dateStr = new Date(log.brewedAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            return (
              <article
                key={log.id}
                className="rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] border border-[#30231D]/10 dark:border-[#F5EFE6]/10 p-5 space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#8B7C70]">
                      {dateStr} · {log.origin} · {log.processing} · {log.roast} roast
                    </p>
                    <h2 className="font-display text-xl font-semibold mt-0.5">
                      {log.coffeeBrand ? `${log.coffeeBrand} — ` : ''}
                      {log.coffeeProfileName}
                    </h2>
                    <p className="text-xs text-[#C97852] font-medium">
                      {log.recipeName} ({log.recipeCreator})
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" aria-label={`Rated ${log.rating} out of 5`}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= log.rating
                            ? 'fill-[#E9B96A] text-[#E9B96A]'
                            : 'text-[#8B7C70]/30'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Tabular Brew Metrics */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#30231D] dark:text-[#E5D7C8] pt-2 border-t border-[#30231D]/8 dark:border-[#F5EFE6]/8">
                  <span>{log.doseGrams}g / {log.waterGrams}g</span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>1:{log.ratio}</span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>{formatTemperature(log.waterTempC, preferences.temperatureUnit)}</span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>
                    {log.grindSize} ({log.grinderBrand}
                    {log.grinderSetting ? ` ${log.grinderSetting}` : ''})
                  </span>
                  <span aria-hidden="true" className="text-[#8B7C70]">·</span>
                  <span>Time {formatTimeMMSS(log.totalBrewTimeSec)}</span>
                </div>

                {log.tasteFeedback.length > 0 && (
                  <p className="text-xs font-medium text-[#899783]">
                    {log.tasteFeedback.join(' · ')}
                  </p>
                )}

                {(log.flavourNotes || log.personalNotes || log.nextTimeAdjustment) && (
                  <div className="text-xs text-[#6D5D53] dark:text-[#C5B4A5] space-y-1">
                    {log.flavourNotes && (
                      <p>
                        <strong>Flavour:</strong> {log.flavourNotes}
                      </p>
                    )}
                    {log.personalNotes && (
                      <p>
                        <strong>Notes:</strong> {log.personalNotes}
                      </p>
                    )}
                    {log.nextTimeAdjustment && (
                      <p>
                        <strong>Next time:</strong> {log.nextTimeAdjustment}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleCompare(log.id)}
                    aria-pressed={comparing}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                      comparing
                        ? 'border-[#C97852] bg-[#C97852]/10 text-[#C97852]'
                        : 'border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-[#8B7C70]'
                    }`}
                  >
                    {comparing ? <Check className="w-3.5 h-3.5" /> : <GitCompare className="w-3.5 h-3.5" />}
                    Compare
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateAsRecipe(log)}
                    className="min-h-[38px] px-3 rounded-xl border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold text-[#6D5D53] dark:text-[#C5B4A5] inline-flex items-center gap-1.5 hover:border-[#C97852]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplicate Recipe
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingLog({ ...log })}
                    aria-label={`Edit brew record for ${log.coffeeProfileName}`}
                    className="min-h-[38px] px-3 rounded-xl border border-[#30231D]/12 dark:border-[#F5EFE6]/12 text-xs font-semibold text-[#6D5D53] dark:text-[#C5B4A5] inline-flex items-center gap-1.5 hover:border-[#C97852]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(log)}
                    aria-label={`Delete brew record for ${log.coffeeProfileName}`}
                    className="min-h-[38px] px-3 rounded-xl border border-red-500/20 text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Edit Journal Entry Modal */}
      {editingLog && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-log-title"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] p-6 space-y-4 border border-[#30231D]/10 dark:border-[#F5EFE6]/10"
          >
            <div className="flex items-center justify-between">
              <h2 id="edit-log-title" className="font-display text-xl font-semibold">
                Edit Brew Entry
              </h2>
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                aria-label="Close edit dialog"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-[#8B7C70] mb-1">Rating</label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setEditingLog({ ...editingLog, rating: s })}
                    className="p-2"
                    aria-label={`Set rating to ${s} stars`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        s <= editingLog.rating
                          ? 'fill-[#E9B96A] text-[#E9B96A]'
                          : 'text-[#8B7C70]/35'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="edit-flavour" className="block text-xs text-[#8B7C70] mb-1">
                Flavour Notes
              </label>
              <input
                id="edit-flavour"
                type="text"
                value={editingLog.flavourNotes}
                onChange={(e) =>
                  setEditingLog({ ...editingLog, flavourNotes: e.target.value })
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm"
              />
            </div>

            <div>
              <label htmlFor="edit-notes" className="block text-xs text-[#8B7C70] mb-1">
                Personal Notes
              </label>
              <textarea
                id="edit-notes"
                rows={2}
                value={editingLog.personalNotes}
                onChange={(e) =>
                  setEditingLog({ ...editingLog, personalNotes: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm"
              />
            </div>

            <div>
              <label htmlFor="edit-adj" className="block text-xs text-[#8B7C70] mb-1">
                Next Time Adjustment
              </label>
              <input
                id="edit-adj"
                type="text"
                value={editingLog.nextTimeAdjustment}
                onChange={(e) =>
                  setEditingLog({
                    ...editingLog,
                    nextTimeAdjustment: e.target.value,
                  })
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F0E7] dark:bg-[#2E2520] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-[#8B7C70]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#C97852] text-[#FFFBF5] text-sm font-semibold"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Brew Comparison Modal */}
      {showCompare && compareLogs.length >= 2 && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compare-brews-title"
        >
          <div className="w-full sm:max-w-3xl max-h-[85dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFFBF5] dark:bg-[#241D19] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="compare-brews-title" className="font-display text-2xl font-semibold">
                Compare Logged Brews
              </h2>
              <button
                type="button"
                onClick={() => setShowCompare(false)}
                aria-label="Close brew comparison"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#30231D]/10 dark:border-[#F5EFE6]/10">
                    <th className="py-2 pr-3 text-[#8B7C70]">Metric</th>
                    {compareLogs.map((l) => (
                      <th key={l.id} className="py-2 px-2 font-display">
                        {l.coffeeProfileName}
                        <span className="block font-sans text-xs font-normal text-[#8B7C70]">
                          {l.recipeName}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#30231D]/8 dark:divide-[#F5EFE6]/8">
                  <tr>
                    <td className="py-2 pr-3 text-[#8B7C70]">Rating</td>
                    {compareLogs.map((l) => (
                      <td key={l.id} className="py-2 px-2 font-mono font-semibold text-[#E9B96A]">
                        {l.rating}/5
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-[#8B7C70]">Dose / Water</td>
                    {compareLogs.map((l) => (
                      <td key={l.id} className="py-2 px-2 font-mono">
                        {l.doseGrams}g / {l.waterGrams}g (1:{l.ratio})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-[#8B7C70]">Temp / Grind</td>
                    {compareLogs.map((l) => (
                      <td key={l.id} className="py-2 px-2">
                        {formatTemperature(l.waterTempC, preferences.temperatureUnit)} · {l.grindSize} ({l.grinderSetting || l.grinderBrand})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-[#8B7C70]">Brew Time</td>
                    {compareLogs.map((l) => (
                      <td key={l.id} className="py-2 px-2 font-mono">
                        {formatTimeMMSS(l.totalBrewTimeSec)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-[#8B7C70]">Taste</td>
                    {compareLogs.map((l) => (
                      <td key={l.id} className="py-2 px-2">
                        {l.tasteFeedback.join(', ') || '—'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
