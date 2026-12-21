#!/usr/bin/env node
/**
 * Controlled concurrency load test for Avtive V1 (default: 100 concurrent simulated users).
 * Measures RPS, p50/p95/p99 latency, status distribution, and unexpected server error rate
 * against a running Next.js production server (`next start`).
 *
 * Usage:
 *   node scripts/load-test.mjs --base-url=http://127.0.0.1:3100 --users=100 --rounds=3
 */

import { performance } from "node:perf_hooks";

function parseArg(name, fallback) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const baseUrl = parseArg("base-url", "http://127.0.0.1:3100").replace(/\/+$/, "");
const concurrentUsers = Math.max(1, Number.parseInt(parseArg("users", "100"), 10) || 100);
const roundsPerUser = Math.max(1, Number.parseInt(parseArg("rounds", "3"), 10) || 3);

const SCENARIOS = [
  { name: "GET /", path: "/", method: "GET", expected: [200] },
  { name: "GET /login", path: "/login", method: "GET", expected: [200] },
  { name: "GET /register", path: "/register", method: "GET", expected: [200] },
  { name: "GET /forgot-password", path: "/forgot-password", method: "GET", expected: [200] },
  { name: "GET /workspaces/invite/[token]", path: "/workspaces/invite/load-test-token-1234567890", method: "GET", expected: [200] },
  { name: "GET /dashboard (auth redirect)", path: "/dashboard", method: "GET", expected: [200, 307, 308] },
  { name: "GET /p/[unknown-slug]", path: "/p/load-test-nonexistent-card", method: "GET", expected: [404] },
  { name: "GET /r/[invalid-token]", path: "/r/load-test-invalid-rec-token", method: "GET", expected: [200] },
];

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(1));
}

async function runVirtualUser(userIndex) {
  const records = [];
  for (let round = 0; round < roundsPerUser; round += 1) {
    const scenario = SCENARIOS[(userIndex + round) % SCENARIOS.length];
    const start = performance.now();
    try {
      const res = await fetch(`${baseUrl}${scenario.path}`, {
        method: scenario.method,
        redirect: "manual",
      });
      await res.arrayBuffer();
      const durationMs = performance.now() - start;
      const ok = scenario.expected.includes(res.status);
      records.push({
        scenario: scenario.name,
        status: res.status,
        durationMs,
        ok,
      });
    } catch (err) {
      records.push({
        scenario: scenario.name,
        status: 0,
        durationMs: performance.now() - start,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return records;
}

async function main() {
  const suiteStart = performance.now();
  const batches = await Promise.all(
    Array.from({ length: concurrentUsers }, (_, i) => runVirtualUser(i))
  );
  const totalElapsedSec = (performance.now() - suiteStart) / 1000;
  const all = batches.flat();
  const durations = all.map((r) => r.durationMs).sort((a, b) => a - b);
  const failures = all.filter((r) => !r.ok);

  const byScenario = {};
  for (const r of all) {
    if (!byScenario[r.scenario]) {
      byScenario[r.scenario] = { count: 0, errors: 0, durations: [] };
    }
    byScenario[r.scenario].count += 1;
    if (!r.ok) byScenario[r.scenario].errors += 1;
    byScenario[r.scenario].durations.push(r.durationMs);
  }

  const scenarioSummary = Object.entries(byScenario).map(([name, info]) => {
    const sorted = [...info.durations].sort((a, b) => a - b);
    return {
      scenario: name,
      requests: info.count,
      errors: info.errors,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      p99Ms: percentile(sorted, 99),
    };
  });

  const statusCounts = {};
  for (const r of all) {
    statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
  }

  const report = {
    baseUrl,
    concurrentUsers,
    roundsPerUser,
    totalRequests: all.length,
    totalDurationSec: Number(totalElapsedSec.toFixed(2)),
    requestsPerSecond: Number((all.length / Math.max(totalElapsedSec, 0.001)).toFixed(1)),
    errorCount: failures.length,
    errorRatePercent: Number(((failures.length / Math.max(all.length, 1)) * 100).toFixed(2)),
    latencyMs: {
      p50: percentile(durations, 50),
      p95: percentile(durations, 95),
      p99: percentile(durations, 99),
      max: Number((durations[durations.length - 1] ?? 0).toFixed(1)),
    },
    statusCounts,
    byScenario: scenarioSummary,
  };

  console.log(JSON.stringify(report, null, 2));
  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
