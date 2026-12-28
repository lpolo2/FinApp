import {
  allocations,
  debtPayment,
  totals,
  type GraphData,
  type NodeType,
  type RecurrenceFrequency,
} from '../common/finance';
import type { SimulationResult, DebtRow } from '../simulation/simulation-types';

export interface DemoSimulationInput {
  sim_type: 'monte_carlo' | 'markov' | 'debt';
  years: number;
  nodes: {
    id: string;
    name?: string;
    type: NodeType;
    balance: number;
    apr: number;
    min_payment?: number;
    frequency?: RecurrenceFrequency;
    interval_count?: number;
    asset_growth_rate?: number;
  }[];
  edges?: {
    source: string;
    target: string;
    monthly_fixed_flow?: number;
    percentage_flow?: number;
  }[];
  investment_rate?: number;
  income_basis?: 'gross' | 'net';
  tax_rate?: number;
  income_growth?: number;
  expense_growth?: number;
  annual_return?: number;
  annual_volatility?: number;
  annual_fee?: number;
  inflation_rate?: number;
  borrowing_apr?: number;
  target?: number;
}
const bounded = (v: number | undefined, fallback: number, min: number, max: number) =>
  Number.isFinite(v) ? Math.max(min, Math.min(max, v!)) : fallback;

/** A bounded educational model. Runs locally; no service, worker or network is used. */
export function simulateDemo(input: DemoSimulationInput): SimulationResult {
  if (!['monte_carlo', 'markov', 'debt'].includes(input.sim_type))
    throw Error('Choose a supported demo model.');
  if (!Array.isArray(input.nodes) || input.nodes.length > 300 || (input.edges?.length ?? 0) > 1200)
    throw Error('Choose a smaller demo scenario.');
  if (
    input.nodes.some(
      (n) =>
        !Number.isFinite(n.balance) ||
        Math.abs(n.balance) > 1e12 ||
        !Number.isFinite(n.apr) ||
        n.apr < 0 ||
        n.apr > 1000,
    )
  )
    throw Error('Scenario values must be finite and within the demo limits.');
  const years = Math.round(bounded(input.years, 20, 1, 50));
  const graph: GraphData = {
    nodes: input.nodes.map((n) => ({
      id: n.id,
      name: n.name || n.id,
      nodeType: n.type,
      amountOrBalance: n.balance,
      interestRateApr: n.apr,
      minPayment: n.min_payment,
      frequency: n.frequency,
      intervalCount: n.interval_count,
    })),
    edges: (input.edges ?? []).map((e, i) => ({
      id: String(i),
      sourceNodeId: e.source,
      targetNodeId: e.target,
      monthlyFixedFlow: e.monthly_fixed_flow ?? null,
      percentageFlow: e.percentage_flow ?? null,
    })),
    assumptions: {
      incomeBasis: input.income_basis === 'net' ? 'net' : 'gross',
      taxRate: bounded(input.tax_rate, 0.2, 0, 1) * 100,
      incomeGrowth: bounded(input.income_growth, 0.025, -0.2, 0.2) * 100,
      expenseGrowth: bounded(input.expense_growth, 0.025, -0.2, 0.2) * 100,
    },
  };
  const t = totals(graph);
  const allocation = allocations(
    graph,
    Math.max(0, t.surplus),
    bounded(input.investment_rate, 100, 0, 100),
  );
  const annualReturn = bounded(input.annual_return, 0.07, -0.5, 0.5);
  const volatility = bounded(input.annual_volatility, 0.15, 0, 0.8);
  const fee = bounded(input.annual_fee, 0, 0, 0.1);
  const inflation = bounded(input.inflation_rate, 0, 0, 0.2);
  const contribution = Math.min(Math.max(0, t.surplus), Math.max(0, allocation.investment));
  const base: SimulationResult = {
    status: 'success',
    model_version: 3,
    inputs: { ...input, years, annual_return: annualReturn, annual_volatility: volatility },
    metrics: {
      initial_investment: t.netWorth,
      monthly_contribution: contribution,
      monthly_income: t.income,
      monthly_expenses: t.expenses,
      minimum_debt_payments: t.payments,
      monthly_surplus: t.surplus,
      years,
      monthly_taxes: t.taxes,
      take_home_income: t.takeHome,
      planned_investment: contribution,
      planned_savings: allocation.plannedSavings,
      unassigned_surplus: t.surplus - contribution - allocation.plannedSavings,
      monthly_cash_saving: t.surplus - contribution,
    },
    assumptions: [
      'Educational browser model using editable assumptions and fictional sample data.',
      'No live market calibration. Simplified monthly cash flows; no tax advice or guarantee of future outcomes.',
      'Recurring ledger rules are excluded; monthly income, expenses and payments come from the Node Graph.',
    ],
    market_data: {
      status: 'manual',
      source: 'Browser demo · editable illustrative assumptions, no live data',
      observations: 0,
      annual_return: annualReturn,
      annual_volatility: volatility,
      method:
        input.sim_type === 'markov'
          ? 'Illustrative two-state monthly regime model'
          : 'Monthly lognormal returns',
      pending: false,
      regime_transitions:
        input.sim_type === 'markov'
          ? [
              [0.96, 0.04],
              [0.12, 0.88],
            ]
          : null,
    },
  };
  const debtNodes = graph.nodes.filter((n) => n.nodeType === 'DEBT');
  const monthlyBudget =
    t.payments + (Math.max(0, t.surplus) * bounded(input.investment_rate, 100, 0, 100)) / 100;
  function debtPath(strategy: 'avalanche' | 'snowball') {
    const loans = debtNodes.map((n) => ({
      id: n.id,
      balance: Math.max(0, n.amountOrBalance),
      apr: Math.max(0, n.interestRateApr) / 1200,
      min: debtPayment(n, graph),
    }));
    let interest = 0,
      payoff: number | null = loans.every((n) => n.balance < 0.005) ? 0 : null;
    const rows: DebtRow[] = [];
    for (let month = 0; month <= years * 12; month++) {
      if (month) {
        let available = monthlyBudget;
        for (const n of loans) {
          const charge = n.balance * n.apr;
          interest += charge;
          n.balance += charge;
        }
        // Pay contractual minimums first, then roll all extra money into the chosen priority.
        for (const n of loans) {
          const paid = Math.min(n.balance, n.min, Math.max(0, available));
          n.balance -= paid;
          available -= paid;
        }
        const order = [...loans].sort((a, b) =>
          strategy === 'avalanche' ? b.apr - a.apr : a.balance - b.balance,
        );
        for (const n of order) {
          const paid = Math.min(n.balance, Math.max(0, available));
          n.balance -= paid;
          available -= paid;
        }
        if (payoff === null && loans.every((n) => n.balance < 0.005)) payoff = month;
      }
      rows.push({
        month,
        freed_cash_flow: loans.filter((n) => n.balance < 0.005).reduce((sum, n) => sum + n.min, 0),
        ...Object.fromEntries(loans.map((n) => [n.id, n.balance])),
      });
      if (payoff !== null) break;
    }
    return {
      rows,
      summary: {
        paid_off: payoff !== null,
        months: payoff,
        remaining_balance: loans.reduce((sum, n) => sum + n.balance, 0),
        total_interest: interest,
        monthly_budget: monthlyBudget,
      },
    };
  }
  if (input.sim_type === 'debt') {
    const avalanche = debtPath('avalanche'),
      snowball = debtPath('snowball');
    return {
      ...base,
      debt: { avalanche: avalanche.rows, snowball: snowball.rows },
      debt_summary: { avalanche: avalanche.summary, snowball: snowball.summary },
      debt_labels: Object.fromEntries(debtNodes.map((n) => [n.id, n.name])),
    };
  }
  // A reproducible seed keeps slider comparisons stable. This is a simulation PRNG, not security code.
  let seed = 20261228;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  const paths = 256,
    samples: number[][] = Array.from({ length: years + 1 }, () => []);
  const initialCash = graph.nodes
    .filter((n) => ['CHECKING', 'SAVINGS'].includes(n.nodeType))
    .reduce((s, n) => s + n.amountOrBalance, 0);
  const propertyAt = (years: number) =>
    input.nodes
      .filter((n) => n.type === 'ASSET')
      .reduce(
        (sum, n) =>
          sum + n.balance * Math.pow(1 + bounded(n.asset_growth_rate, 0, -0.99, 1), years),
        0,
      );
  // Forecast debt uses minimums only: discretionary surplus remains available for investment and cash.
  const debts = debtNodes.map((n) => ({
    balance: n.amountOrBalance,
    apr: n.interestRateApr / 1200,
    min: debtPayment(n, graph),
  }));
  const balances = [t.debt];
  const payments = [0];
  for (let m = 1; m <= years * 12; m++) {
    let paid = 0;
    for (const d of debts) {
      d.balance *= 1 + d.apr;
      const p = Math.min(d.balance, d.min);
      d.balance -= p;
      paid += p;
    }
    balances.push(debts.reduce((s, d) => s + d.balance, 0));
    payments.push(paid);
  }
  for (let p = 0; p < paths; p++) {
    let investments = t.totalInvestments,
      cash = initialCash,
      bear = false;
    samples[0].push(t.netWorth);
    for (let m = 1; m <= years * 12; m++) {
      const y = (m - 1) / 12;
      const net = t.takeHome * Math.pow(1 + graph.assumptions!.incomeGrowth / 100, y);
      const costs = t.expenses * Math.pow(1 + graph.assumptions!.expenseGrowth / 100, y);
      const surplus = net - costs - payments[m];
      const invested = Math.max(0, Math.min(contribution, surplus));
      if (input.sim_type === 'markov' && random() < (bear ? 0.12 : 0.04)) bear = !bear;
      const drift = annualReturn - fee + (input.sim_type === 'markov' ? (bear ? -0.18 : 0.04) : 0);
      investments =
        investments *
          Math.exp(
            (drift - (volatility * volatility) / 2) / 12 + (volatility / Math.sqrt(12)) * normal(),
          ) +
        invested;
      cash += surplus - invested;
      if (cash < 0 && investments > 0) {
        const draw = Math.min(investments, -cash);
        investments -= draw;
        cash += draw;
      }
      if (cash < 0) cash *= 1 + bounded(input.borrowing_apr, 0.12, 0, 1) / 12;
      if (m % 12 === 0)
        samples[m / 12].push(
          (investments + cash + propertyAt(m / 12) - balances[m]) / Math.pow(1 + inflation, m / 12),
        );
    }
  }
  const points = samples.map((values, year) => {
    values.sort((a, b) => a - b);
    return {
      year,
      p10: values[Math.floor(paths * 0.1)],
      p50: values[Math.floor(paths * 0.5)],
      p90: values[Math.floor(paths * 0.9)],
      reference: (t.netWorth + t.surplus * 12 * year) / Math.pow(1 + inflation, year),
    };
  });
  const ending = samples[years],
    target = bounded(input.target, 500000, 0, 1e12);
  return {
    ...base,
    [input.sim_type]: points,
    summary: {
      simulation_paths: paths,
      probability_positive: ending.filter((v) => v > 0).length / paths,
      probability_target: ending.filter((v) => v >= target).length / paths,
      target,
      median_contributions: contribution * 12 * years,
      median_borrowing: 0,
      first_positive_median_year: points.find((p) => p.p50 > 0)?.year ?? null,
    },
  };
}
