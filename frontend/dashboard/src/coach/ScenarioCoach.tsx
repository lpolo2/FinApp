import { useState } from 'react';
import type { GraphData } from '../common/finance';
import type { SimulationDefaults } from '../simulation/simulationPreferences';
import { coachChecks, coachInputs, coachPresets, runCoachComparison } from './coach-engine';
import type { CoachComparison, CoachPreset } from './coach-engine';
import { Comparison } from './CoachComparison';
export function ScenarioCoach({
  graph,
  onOpenGraph,
  defaults,
}: {
  graph?: GraphData;
  onOpenGraph: () => void;
  defaults?: SimulationDefaults;
}) {
  const [preset, setPreset] = useState<CoachPreset>('expenses');
  const [years, setYears] = useState(defaults?.years ?? 20);
  const [result, setResult] = useState<CoachComparison | null>(null);
  const [error, setError] = useState('');
  const checks = graph ? coachChecks(graph) : [];
  return (
    <section className="space-y-5 py-6">
      <h2 className="text-2xl text-text">Scenario guide</h2>
      <p className="text-sm text-muted">
        Compare a fictional baseline with one changed assumption. Calculations run in your browser
        using a simplified educational model.
      </p>
      {checks.map((check) => (
        <p key={check} className="text-sm text-muted">
          {check}
        </p>
      ))}
      <div className="flex flex-wrap gap-4 items-center text-text">
        <label>
          What changes?{' '}
          <select
            className="rounded border border-border bg-surface p-2"
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value as CoachPreset);
              setResult(null);
            }}
          >
            {Object.entries(coachPresets).map(([key, value]) => (
              <option key={key} value={key}>
                {value.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Years{' '}
          <input
            className="w-20 rounded border border-border bg-surface p-2"
            type="number"
            min="1"
            max="50"
            value={years}
            onChange={(e) => {
              setYears(Math.max(1, Math.min(50, Number(e.target.value) || 1)));
              setResult(null);
            }}
          />
        </label>
        <button
          className="rounded-lg bg-primary text-primary-fg px-4 py-2 cursor-pointer"
          disabled={!graph}
          onClick={async () => {
            if (!graph) return;
            setError('');
            try {
              setResult(
                await runCoachComparison(
                  coachInputs(graph, 'monte_carlo', years, preset),
                  coachPresets[preset].title,
                  new AbortController().signal,
                ),
              );
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Comparison unavailable.');
            }
          }}
        >
          Compare scenarios
        </button>
        <button className="underline cursor-pointer" onClick={onOpenGraph}>
          Edit Node Graph
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {result && <Comparison result={result} />}
    </section>
  );
}
