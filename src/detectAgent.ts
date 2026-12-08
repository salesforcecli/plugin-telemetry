/*
 * Copyright 2026, Salesforce, Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

export type AgentInfo = {
  agentHarness: string;
};

// Sent when no agent signal is recognized, so the field always has a value.
export const NOT_DETECTED = 'not-detected';

type Env = NodeJS.ProcessEnv;

const MAX_VALUE_LENGTH = 100;

/** True if any of the keys is set to a non-empty value. An empty value must not hide the next key. */
const hasAny = (env: Env, ...keys: string[]): boolean => keys.some((key) => Boolean(env[key]));

const clean = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim().toLowerCase();
  return trimmed ? trimmed.slice(0, MAX_VALUE_LENGTH) : undefined;
};

// Known AI_AGENT values that name an agent we already report under a different name.
const AI_AGENT_ALIASES: Record<string, string> = {
  // eslint-disable-next-line camelcase
  github_copilot_vscode_agent: 'github-copilot',
  // eslint-disable-next-line camelcase
  github_copilot_cloud_agent: 'github-copilot',
};

// Sent when AI_AGENT is set but isn't a simple name, so arbitrary values (emails, paths) never reach telemetry.
export const OTHER = 'other';

const SIMPLE_NAME = /^[a-z0-9._-]+$/;

/**
 * AI_AGENT may be a plain name ("claude-code") or a harness string
 * like "claude-code_2-1-332_agent" (name_version_mode). Keep only the name.
 * The version must contain a separator ("2-1-332", "1.2.0") so names like "gpt_5_codex" are kept whole.
 */
export const parseAiAgent = (value: string | undefined): string | undefined => {
  const cleaned = clean(value);
  if (!cleaned) return undefined;
  const match = /^(.+?)_\d+[.-]\d[\d.-]*(?:_|$)/.exec(cleaned);
  const name = match ? match[1] : cleaned;
  const resolved = AI_AGENT_ALIASES[name] ?? name;
  return SIMPLE_NAME.test(resolved) ? resolved : OTHER;
};

/**
 * Checks tool-specific env vars. First match wins, so order matters:
 * - Grok comes before Claude Code because it can also set CLAUDECODE.
 */
export const guessAgentFromEnv = (env: Env = process.env): string | undefined => {
  if (hasAny(env, 'GROK_PLUGIN_ROOT', 'GROK_PLUGIN_DATA', 'GROK_SESSION_ID')) return 'grok';
  if (hasAny(env, 'CLAUDECODE', 'CLAUDE_CODE')) return 'claude-code';
  if (hasAny(env, 'CODEX_THREAD_ID', 'CODEX_SANDBOX', 'CODEX_CI', 'CODEX_SANDBOX_NETWORK_DISABLED')) return 'codex';
  if (hasAny(env, 'CURSOR_AGENT') || env.CURSOR_EXTENSION_HOST_ROLE === 'agent-exec') return 'cursor';
  if (hasAny(env, 'COPILOT_AGENT', 'COPILOT_CLI')) return 'github-copilot';
  if (env.GEMINI_CLI) return 'gemini-cli';
  if (hasAny(env, 'ANTIGRAVITY_AGENT', 'ANTIGRAVITY_CLI_ALIAS')) return 'antigravity';
  if (hasAny(env, 'JUNIE_DATA', 'JUNIE_SHIM_PATH')) return 'junie';
  if (env.CLINE_ACTIVE) return 'cline';
  if (env.AUGMENT_AGENT) return 'augment';
  if (hasAny(env, 'OPENCODE', 'OPENCODE_CLIENT')) return 'opencode';
};

/**
 * Agent name priority: AI_AGENT (cross-tool convention; any tool can set it to tag itself) -> tool-specific env vars (inferred).
 * NOT_DETECTED when there is no agent signal we recognize.
 */
export const detectAgent = (env: Env = process.env): AgentInfo => ({
  agentHarness: parseAiAgent(env.AI_AGENT) ?? guessAgentFromEnv(env) ?? NOT_DETECTED,
});
