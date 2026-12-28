const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const { buildSync } = require('../../landing/node_modules/esbuild');
const { socialMetadata } = require('../../scripts/social-metadata.cjs');
function load(file) {
  const runtime = {
    module: { exports: {} },
    Response,
    URL,
    DOMException,
    AbortController,
    console,
    fetch: () => {
      throw Error('Network must never be used.');
    },
  };
  vm.runInNewContext(
    buildSync({
      entryPoints: [path.resolve(__dirname, '../../dashboard/src', file)],
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
    }).outputFiles[0].text,
    runtime,
  );
  return runtime.module.exports;
}
const { demoRequest } = load('demo/request.ts');
const { simulateDemo } = load('demo/simulation.ts');
const { parseGraph, totals } = load('common/finance.ts');
const { validRun } = load('history/run-store.ts');
const scenarios = require('../../dashboard/src/demo/scenarios.json');
function payload(profile = '2', type = 'monte_carlo', options = {}) {
  const graph = parseGraph(scenarios[profile]);
  return {
    sim_type: type,
    years: 5,
    investment_rate: 100,
    annual_return: 0.07,
    annual_volatility: 0.15,
    tax_rate: 0.2,
    income_growth: 0.025,
    expense_growth: 0.025,
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      name: n.name,
      type: n.nodeType,
      balance: n.amountOrBalance,
      apr: n.interestRateApr,
      min_payment: n.minPayment,
    })),
    edges: graph.edges.map((e) => ({
      source: e.sourceNodeId,
      target: e.targetNodeId,
      monthly_fixed_flow: e.monthlyFixedFlow,
      percentage_flow: e.percentageFlow,
    })),
    ...options,
  };
}
test('all three public profiles load from validated fictional data without network access', async () => {
  for (const id of ['1', '2', '3']) {
    const response = await demoRequest('/demo/graph/' + id);
    assert.equal(response.status, 200);
    const graph = parseGraph((await response.json()).data);
    assert.ok(graph.nodes.length >= 6);
    assert.equal(totals(graph).netWorth, totals(parseGraph(scenarios[id])).netWorth);
  }
});
test('external URLs, authentication, unknown profiles and arbitrary writes fail closed', async () => {
  for (const url of [
    'https://example.com',
    'http://127.0.0.1:8081',
    '/api/v1/auth/session',
    '/demo/users/me',
    '/demo/graph/999',
  ])
    assert.ok((await demoRequest(url)).status >= 400);
  assert.equal((await demoRequest('/demo/graph/1', { method: 'POST', body: '{}' })).status, 405);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(demoRequest('/demo/graph/1', { signal: controller.signal }), {
    name: 'AbortError',
  });
});
test('sample charts remain ordered, finite, bounded and explicitly fictional', async () => {
  for (const kind of ['stocks', 'crypto'])
    for (const period of ['1d', '1mo', '1y', '5y']) {
      const data = await (
        await demoRequest(`/demo/market/${kind}/SPY/chart?period=${period}`)
      ).json();
      assert.equal(data.source, 'Fictional demo data');
      assert.equal(data.period, period);
      assert.ok(data.points.length <= 250);
      assert.ok(
        data.points.every(
          (p, i) =>
            Number.isFinite(p.close) &&
            p.close > 0 &&
            (!i || Date.parse(p.date) > Date.parse(data.points[i - 1].date)),
        ),
      );
    }
});
test('forecasts respond to inputs, preserve initial net worth, and return reproducible ordered ranges', () => {
  for (const id of ['1', '2', '3'])
    for (const type of ['monte_carlo', 'markov']) {
      const input = payload(id, type),
        result = simulateDemo(input);
      assert.equal(result.model_version, 3);
      assert.equal(result[type].length, 6);
      assert.equal(result[type][0].p50, totals(parseGraph(scenarios[id])).netWorth);
      assert.deepEqual(result, simulateDemo(input));
      assert.ok(
        result[type].every(
          (p) => [p.p10, p.p50, p.p90].every(Number.isFinite) && p.p10 <= p.p50 && p.p50 <= p.p90,
        ),
      );
      assert.ok(result.summary.probability_target >= 0 && result.summary.probability_target <= 1);
    }
  const a = simulateDemo(payload('3', 'monte_carlo', { annual_volatility: 0, annual_return: 0 }));
  const b = simulateDemo(payload('3', 'monte_carlo', { annual_volatility: 0, annual_return: 0.1 }));
  assert.ok(b.monte_carlo.at(-1).p50 > a.monte_carlo.at(-1).p50);
});
test('debt comparisons use equal budgets, conserve zero-interest principal and report non-payoff', () => {
  const input = payload('1', 'debt', {
    years: 1,
    investment_rate: 0,
    nodes: [
      { id: 'loan', name: 'Sample loan', type: 'DEBT', balance: 1200, apr: 0, min_payment: 100 },
    ],
    edges: [],
  });
  const result = simulateDemo(input);
  assert.equal(result.debt_summary.avalanche.months, 12);
  assert.equal(result.debt_summary.avalanche.total_interest, 0);
  assert.equal(result.debt.avalanche.at(-1).loan, 0);
  assert.equal(
    result.debt_summary.avalanche.monthly_budget,
    result.debt_summary.snowball.monthly_budget,
  );
  input.nodes[0].apr = 24;
  input.nodes[0].min_payment = 0;
  const unpaid = simulateDemo(input);
  assert.equal(unpaid.debt_summary.avalanche.paid_off, false);
  assert.ok(unpaid.debt_summary.avalanche.remaining_balance > 1200);
});
test('forecast input sizes and invalid values are rejected or bounded', () => {
  assert.throws(
    () => simulateDemo(payload('1', 'monte_carlo', { nodes: Array(301).fill({}) })),
    /smaller/,
  );
  assert.throws(
    () => simulateDemo(payload('1', 'monte_carlo', { nodes: [{ balance: NaN, apr: 0 }] })),
    /finite/,
  );
  assert.throws(() => simulateDemo(payload('1', 'unexpected')), /supported/);
  assert.equal(simulateDemo(payload('1', 'monte_carlo', { years: 1e9 })).monte_carlo.length, 51);
});
test('non-liquid property is valued separately and not sold to fund a shortfall', () => {
  const result = simulateDemo(
    payload('1', 'monte_carlo', {
      years: 1,
      annual_volatility: 0,
      annual_return: 0,
      borrowing_apr: 0,
      nodes: [
        { id: 'home', type: 'ASSET', balance: 1000, apr: 0, asset_growth_rate: 0.1 },
        { id: 'cost', type: 'EXPENSE', balance: 10, apr: 0 },
      ],
      edges: [],
      expense_growth: 0,
    }),
  );
  assert.ok(Math.abs(result.monte_carlo.at(-1).p50 - 980) < 0.001);
});
test('all forecast formats can be validated as saved browser snapshots', () => {
  for (const kind of ['monte_carlo', 'markov', 'debt']) {
    const result = simulateDemo(payload('1', kind));
    if (kind === 'debt') result.inputs.debt_strategy = 'avalanche';
    const final = kind === 'debt' ? null : result[kind].at(-1),
      remaining = result.debt_summary?.avalanche.remaining_balance;
    const summary = {
      id: 'example',
      title: 'Demo forecast',
      kind,
      createdAt: '2026-12-28T12:00:00Z',
      years: 5,
      p10: final?.p10 ?? remaining,
      p50: final?.p50 ?? remaining,
      p90: final?.p90 ?? remaining,
    };
    assert.equal(validRun({ summary, inputs: result.inputs, result }), true, kind + ' snapshot');
  }
});
test('Render link previews use the assigned public URL and reject credential-bearing or foreign URLs', () => {
  const html = '<head><meta property="og:image" content="/static/social-preview.png" /></head>';
  const built = socialMetadata(html, 'https://finapp-example.onrender.com', 'index.html');
  assert.ok(
    built.includes('content="https://finapp-example.onrender.com/static/social-preview.png"'),
  );
  assert.ok(built.includes('property="og:url" content="https://finapp-example.onrender.com/"'));
  assert.equal(socialMetadata(html, undefined, 'index.html'), html);
  for (const url of [
    'https://example.com',
    'https://name:password@finapp-example.onrender.com',
    'http://finapp-example.onrender.com',
  ])
    assert.throws(() => socialMetadata(html, url, 'index.html'));
});
