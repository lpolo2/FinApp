import { demoRequest } from '../demo/request';
import { activeGraph, API_BASE, assumptionsFor, totals } from '../common/finance';
import type { GraphData } from '../common/finance';

export type CoachModel = 'monte_carlo' | 'markov';
export const coachModels = { monte_carlo: 'Monte Carlo', markov: 'Markov regime' } as const;

// Shared the supported stress choices with the model gateway.
export { default as coachPresets } from '../demo/coach-options.json';
import coachPresets from '../demo/coach-options.json';
export interface CoachSettings {
  annualReturn: number;
  inflation: number;
  fee: number;
  target: number;
  investmentRate: number;
  intensity: number;
}
export const defaultCoachSettings: CoachSettings = {
  annualReturn: 0.07,
  inflation: 0.025,
  fee: 0,
  target: 500000,
  investmentRate: 100,
  intensity: 1,
};
export type CoachPreset = keyof typeof coachPresets;

// Supplied synthetic inputs so the coach opened without reading the user's graph.
export const sampleScenario: GraphData = {
  nodes: [
    {
      id: 'pay',
      name: 'Monthly salary',
      nodeType: 'INCOME',
      amountOrBalance: 6000,
      interestRateApr: 0,
    },
    {
      id: 'bills',
      name: 'Living expenses',
      nodeType: 'EXPENSE',
      amountOrBalance: 3400,
      interestRateApr: 0,
    },
    {
      id: 'reserve',
      name: 'Cash reserve',
      nodeType: 'SAVINGS',
      amountOrBalance: 12000,
      interestRateApr: 2,
    },
    {
      id: 'investment',
      name: 'Investments',
      nodeType: 'INVESTMENT',
      amountOrBalance: 25000,
      interestRateApr: 0,
    },
  ],
  edges: [],
};

export function prepareCoachScenario(graph: GraphData): GraphData {
  // Excluded archived and disabled accounts together with their attached routes.
  return activeGraph({
    ...graph,
    nodes: graph.nodes.filter((node) => !node.disabled),
  });
}

export function coachChecks(graph: GraphData): string[] {
  // Derived the readiness checks from the same budget totals used by the dashboard.
  const { income, surplus } = totals(graph);
  const checks: string[] = [];
  if (!income)
    checks.push(
      'No income is modeled. Add an income node if this scenario should include earnings.',
    );
  if (surplus <= 0) checks.push('The starting budget has no surplus for additional contributions.');
  if (
    graph.nodes.some(
      (node) => node.nodeType === 'DEBT' && node.amountOrBalance > 0 && !node.interestRateApr,
    )
  ) {
    checks.push('A debt has a zero APR. Check that this matches the loan terms.');
  }
  if (!graph.nodes.some((node) => node.nodeType === 'INVESTMENT')) {
    checks.push(
      'No starting investment account is modeled. The forecast can still invest future surplus.',
    );
  }
  return checks;
}

export function coachInputs(
  graph: GraphData,
  model: CoachModel,
  years: number,
  preset: CoachPreset,
  annualVolatility = 0.15,
  options: Partial<CoachSettings> = {},
) {
  const settings = assumptionsFor(graph);
  const controls = { ...defaultCoachSettings, ...options };
  // Replaced workspace IDs and names with temporary labels before sending model inputs.
  const ids = new Map(graph.nodes.map(({ id }, index) => [id, `coach-node-${index + 1}`]));
  // Kept the scope to graph inputs. Excluded stock holdings, ledger records, and account identity.
  // Converted scenario percentages to fractions for the Python simulation API.
  const baseline = {
    sim_type: model,
    years,
    market_source: 'manual',
    annual_return: controls.annualReturn,
    annual_volatility: annualVolatility,
    annual_fee: controls.fee,
    inflation_rate: controls.inflation,
    target: controls.target,
    investment_rate: controls.investmentRate,
    income_basis: settings.incomeBasis,
    tax_rate: settings.taxRate / 100,
    income_growth: settings.incomeGrowth / 100,
    expense_growth: settings.expenseGrowth / 100,
    nodes: graph.nodes.map((node) => ({
      id: ids.get(node.id),
      name: ids.get(node.id),
      type: node.nodeType,
      balance: node.amountOrBalance,
      apr: node.interestRateApr,
      // Preserved property assumptions in baseline and stress comparisons.
      ...(node.nodeType === 'ASSET'
        ? { asset_growth_rate: (node.assetGrowthRate ?? 0) / 100 }
        : {}),
      frequency: node.frequency,
      interval_count: node.intervalCount,
      min_payment: node.minPayment,
    })),
    edges: graph.edges.map((edge) => ({
      source: ids.get(edge.sourceNodeId),
      target: ids.get(edge.targetNodeId),
      monthly_fixed_flow: edge.monthlyFixedFlow,
      percentage_flow: edge.percentageFlow,
    })),
  };
  // Held every input constant except the selected stress assumption.
  const choice = coachPresets[preset];
  type StressField =
    | 'expense_growth'
    | 'annual_return'
    | 'annual_fee'
    | 'annual_volatility'
    | 'income_growth'
    | 'investment_rate'
    | 'inflation_rate';
  const field = choice.field as StressField;
  // Applied the selected intensity to exactly one input and respected Python's validation limits.
  // Rounded decimal stress inputs before comparing them with the baseline.
  const adjusted = Number(
    Math.min(
      choice.max,
      Math.max(choice.min, baseline[field] + choice.delta * controls.intensity),
    ).toFixed(8),
  );
  const percent = (value: number) =>
    new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 }).format(value);
  return {
    baseline,
    preset,
    stress: { ...baseline, [field]: adjusted },
    before: percent(field === 'investment_rate' ? baseline[field] / 100 : baseline[field]),
    after: percent(field === 'investment_rate' ? adjusted / 100 : adjusted),
    changed: baseline[field] !== adjusted,
  };
}

export interface CoachPoint {
  year: number;
  p10: number;
  p50: number;
  p90: number;
}
interface Outcome {
  downside: number;
  median: number;
  targetChance: number;
  path?: CoachPoint[];
}
export interface CoachComparison {
  baseline: Outcome;
  stress: Outcome;
  label: string;
  preset: CoachPreset;
  years: number;
}

async function runForecast(
  payload: ReturnType<typeof coachInputs>['baseline'],
  signal: AbortSignal,
): Promise<Outcome> {
  const response = await demoRequest(`${API_BASE}/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok)
    throw new Error(
      'The forecast service could not run this scenario. Check that FinApp’s Python service is running.',
    );
  const data = await response.json();
  const final = data?.[payload.sim_type]?.at(-1);
  const chance = data?.summary?.probability_target;
  // Accepted only the selected horizon and finite metrics from the current model contract.
  if (
    data?.status !== 'success' ||
    data.model_version !== 3 ||
    final?.year !== payload.years ||
    ![final?.p10, final?.p50, chance].every(Number.isFinite) ||
    chance < 0 ||
    chance > 1
  ) {
    throw new Error('The forecast service returned an incomplete comparison.');
  }
  // Kept the actual yearly percentile points for interactive comparison charts.
  const path = data[payload.sim_type].filter((point: CoachPoint) =>
    [point.year, point.p10, point.p50, point.p90].every(Number.isFinite),
  );
  return { downside: final.p10, median: final.p50, targetChance: chance, path };
}

export async function runCoachComparison(
  inputs: ReturnType<typeof coachInputs>,
  label: string,
  signal: AbortSignal,
): Promise<CoachComparison> {
  // Matched the model and its fixed random seed across both runs.
  const [baseline, stress] = await Promise.all([
    runForecast(inputs.baseline, signal),
    runForecast(inputs.stress, signal),
  ]);
  return { baseline, stress, label, preset: inputs.preset, years: inputs.baseline.years };
}
