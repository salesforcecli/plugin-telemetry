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

/*
 * Detects whether the CLI was spawned by an AI coding agent, following the guessCI.ts pattern.
 *
 * Env var mappings adapted from:
 *   - @vercel/detect-agent (Apache-2.0) https://github.com/vercel/detect-agent
 *   - std-env (MIT) https://github.com/unjs/std-env
 *   - gcloud CLI googlecloudsdk/core/util/agents.py (Apache-2.0): ANTIGRAVITY_AGENT, KIRO_AGENT_PATH
 */

export type AgentInfo = {
  agentName?: string;
};

type Env = NodeJS.ProcessEnv;

const MAX_VALUE_LENGTH = 100;

/** True if any of the keys is set to a non-empty value. An empty value must not hide the next key. */
const hasAny = (env: Env, ...keys: string[]): boolean => keys.some((key) => Boolean(env[key]));

const isTerminalAttached = (): boolean => Boolean(process.stdin.isTTY) || Boolean(process.stdout.isTTY);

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

/**
 * AI_AGENT may be a plain name ("claude-code") or a harness string
 * like "claude-code_2-1-332_agent" (name_version_mode). Keep only the name.
 */
export const parseAiAgent = (value: string | undefined): string | undefined => {
  const cleaned = clean(value);
  if (!cleaned) return undefined;
  const match = /^(.+?)_\d[\d.-]*(?:_|$)/.exec(cleaned);
  const name = match ? match[1] : cleaned;
  return AI_AGENT_ALIASES[name] ?? name;
};

/**
 * Checks tool-specific env vars. First match wins, so order matters:
 * - Grok comes before Claude Code because it can also set CLAUDECODE.
 * - Environment-level signals (Kiro, Devin) come last so a specific agent wins.
 *
 * @param isInteractive whether a human could be at the terminal; used for signals that
 * are also set in an IDE's integrated terminal (Kiro).
 */
/* eslint-disable complexity */
export const guessAgentFromEnv = (
  env: Env = process.env,
  isInteractive: boolean = isTerminalAttached()
): string | undefined => {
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
  if (env.GOOSE_PROVIDER) return 'goose';
  if (hasAny(env, 'OPENCODE', 'OPENCODE_CLIENT')) return 'opencode';
  if (env.KIRO_AGENT_PATH) return 'kiro';
  // Environment-level signals last, so an agent running inside them wins
  // TERM_PROGRAM=kiro is also set in Kiro's IDE terminal, so only count it with no terminal attached
  if (/kiro/i.test(env.TERM_PROGRAM ?? '') && !isInteractive) return 'kiro';
  if (/devin/i.test(env.EDITOR ?? '')) return 'devin';
};
/* eslint-enable complexity */

/**
 * Agent name priority: SF_AGENT_NAME (explicit) -> AI_AGENT (convention) -> tool-specific env vars (inferred).
 * Undefined for humans and for agents we don't recognize.
 */
export const detectAgent = (env: Env = process.env, isInteractive?: boolean): AgentInfo => ({
  agentName: clean(env.SF_AGENT_NAME) ?? parseAiAgent(env.AI_AGENT) ?? guessAgentFromEnv(env, isInteractive),
});
