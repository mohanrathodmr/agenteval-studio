/**
 * AgentEval Studio — shared types (JSDoc/TypeScript).
 * The app is plain ES modules with no build step; this file gives editors
 * full IntelliSense via `// @ts-check` + JSDoc imports, e.g.
 *   /** @type {import('./types.js').TestCase} *​/
 * Shapes mirror docs/DATA-MODEL.md and sql/schema.sql.
 */
export interface TestCase {
  id: string; name: string; input: string; tags: string[];
  contains: string[]; notContains: string[]; regex: string; exact: string;
  jsonValid: boolean; jsonKeys: string[]; minLen: number; maxLen: number;
}
export interface Suite {
  id: string; name: string; description: string; prompt: string;
  tags: string[]; sample?: boolean; cases: TestCase[];
}
export type RunMode = 'mock' | 'manual' | 'compare';
export interface CheckResult { rule: string; label: string; pass: boolean; detail: string }
export interface CaseResult {
  caseId: string; caseName: string; input: string; response: string;
  score: number; pass: boolean; checks: CheckResult[];
}
export interface Run {
  id: string; suiteId: string; suiteName: string; label: string;
  mode: RunMode; prompt: string; date: string; // ISO 8601
  total: number; passed: number; failed: number;
  avgScore: number; passRate: number; results: CaseResult[];
}
export interface Settings { threshold: number; regressionDrop: number }
export interface AppState { version: 1; suites: Suite[]; runs: Run[]; settings: Settings }
export interface ScoreOutcome { score: number; pass: boolean; checks: CheckResult[] }
export interface Summary { total: number; passed: number; failed: number; avgScore: number; passRate: number }
export interface RegressionAlert { suiteId: string; suiteName: string; prev: Run; latest: Run; drop: number }
export interface CaseStats {
  caseName: string; appearances: number; passRate: number;
  meanScore: number; stddevScore: number; flips: number;
  flakinessScore: number; classification: string; lastOutcome: 'pass' | 'fail';
}
