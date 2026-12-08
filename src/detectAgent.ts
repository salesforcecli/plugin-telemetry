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
  agentHarness?: string;
};

type Env = NodeJS.ProcessEnv;

/** True if any of the keys is set to a non-empty value. An empty value must not hide the next key. */
const hasAny = (env: Env, ...keys: string[]): boolean => keys.some((key) => Boolean(env[key]));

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
 * Agent priority:
 * 1. AI_AGENT, sent as is (trimmed, capped at 64 chars, not normalized), e.g. "claude-code_2-1-332_agent"
 * 2. Tool-specific env vars (inferred)
 * 3. Undefined (not sent) when there is no agent signal we recognize
 */
export const detectAgent = (env: Env = process.env): AgentInfo => ({
  agentHarness: env.AI_AGENT?.trim().slice(0, 64) || guessAgentFromEnv(env), // eslint-disable-line @typescript-eslint/prefer-nullish-coalescing
});
