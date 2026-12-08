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

import { expect } from 'chai';
import { detectAgent, guessAgentFromEnv, parseAiAgent } from '../src/detectAgent.js';

// Tests pass env explicitly so the host process (which may itself be an agent) never leaks in.
describe('detectAgent', () => {
  describe('priority order', () => {
    it('uses SF_AGENT_NAME first', () => {
      const env = { SF_AGENT_NAME: 'My-Agent', AI_AGENT: 'other', CLAUDECODE: '1' };
      expect(detectAgent(env)).to.deep.equal({ agentName: 'my-agent' });
    });

    it('uses AI_AGENT when SF_AGENT_NAME is not set', () => {
      expect(detectAgent({ AI_AGENT: 'claude-code_2-1-332_agent', CODEX_THREAD_ID: 'x' }).agentName).to.equal(
        'claude-code'
      );
    });

    it('infers from tool-specific env vars', () => {
      expect(detectAgent({ CODEX_THREAD_ID: 'abc' }).agentName).to.equal('codex');
    });

    it('treats empty SF_AGENT_NAME as unset', () => {
      expect(detectAgent({ SF_AGENT_NAME: '  ', CLAUDECODE: '1' }).agentName).to.equal('claude-code');
    });

    it('treats whitespace-only AI_AGENT as unset', () => {
      expect(detectAgent({ AI_AGENT: '   ', CODEX_THREAD_ID: 'abc' }).agentName).to.equal('codex');
    });

    it('passes isInteractive through to environment-level checks', () => {
      expect(detectAgent({ TERM_PROGRAM: 'kiro' }, false).agentName).to.equal('kiro');
      expect(detectAgent({ TERM_PROGRAM: 'kiro' }, true).agentName).to.equal(undefined);
    });

    it('caps values at 100 characters', () => {
      expect(detectAgent({ SF_AGENT_NAME: 'a'.repeat(500) }).agentName).to.have.length(100);
    });

    it('returns undefined for a human', () => {
      expect(detectAgent({ PATH: '/usr/bin' })).to.deep.equal({ agentName: undefined });
    });
  });

  describe('parseAiAgent', () => {
    it('keeps plain names', () => expect(parseAiAgent('cursor')).to.equal('cursor'));
    it('strips harness version and mode', () =>
      expect(parseAiAgent('claude-code_2-1-332_agent')).to.equal('claude-code'));
    it('strips a trailing version', () => expect(parseAiAgent('goose_1.2.0')).to.equal('goose'));
    it('keeps underscores that are not followed by a version', () =>
      expect(parseAiAgent('github_copilot')).to.equal('github_copilot'));
    it('returns undefined for empty', () => expect(parseAiAgent('')).to.equal(undefined));
    it('maps the Copilot VS Code agent to github-copilot', () =>
      expect(parseAiAgent('github_copilot_vscode_agent')).to.equal('github-copilot'));
    it('maps the Copilot cloud agent to github-copilot', () =>
      expect(parseAiAgent('GitHub_Copilot_Cloud_Agent')).to.equal('github-copilot'));
  });

  describe('guessAgentFromEnv', () => {
    const INTERACTIVE = true;
    const NON_INTERACTIVE = false;
    const cases: Array<[Record<string, string>, string]> = [
      [{ CLAUDECODE: '1' }, 'claude-code'],
      [{ CLAUDE_CODE: '1' }, 'claude-code'],
      [{ CODEX_SANDBOX: 'seatbelt' }, 'codex'],
      [{ CODEX_THREAD_ID: 'abc' }, 'codex'],
      [{ CODEX_CI: '1' }, 'codex'],
      [{ CODEX_SANDBOX_NETWORK_DISABLED: '1' }, 'codex'],
      [{ CURSOR_AGENT: '1' }, 'cursor'],
      [{ CURSOR_EXTENSION_HOST_ROLE: 'agent-exec' }, 'cursor'],
      [{ COPILOT_AGENT: '1' }, 'github-copilot'],
      [{ COPILOT_CLI: '1' }, 'github-copilot'],
      [{ GEMINI_CLI: '1' }, 'gemini-cli'],
      [{ ANTIGRAVITY_AGENT: '1' }, 'antigravity'],
      [{ ANTIGRAVITY_CLI_ALIAS: 'agy' }, 'antigravity'],
      [{ JUNIE_DATA: '/x' }, 'junie'],
      [{ JUNIE_SHIM_PATH: '/x' }, 'junie'],
      [{ GROK_PLUGIN_ROOT: '/x' }, 'grok'],
      [{ GROK_PLUGIN_DATA: '/x' }, 'grok'],
      [{ GROK_SESSION_ID: 'abc' }, 'grok'],
      [{ CLINE_ACTIVE: 'true' }, 'cline'],
      [{ AUGMENT_AGENT: '1' }, 'augment'],
      [{ GOOSE_PROVIDER: 'openai' }, 'goose'],
      [{ OPENCODE: '1' }, 'opencode'],
      [{ OPENCODE_CLIENT: 'cli' }, 'opencode'],
      [{ KIRO_AGENT_PATH: '/x' }, 'kiro'],
      [{ EDITOR: 'devin-editor' }, 'devin'],
    ];
    cases.forEach(([env, expected]) => {
      it(`${Object.keys(env)[0]} -> ${expected}`, () => expect(guessAgentFromEnv(env, INTERACTIVE)).to.equal(expected));
    });

    describe('ordering', () => {
      it('reports Grok, not claude-code, when Grok sets Claude compatibility markers', () =>
        expect(guessAgentFromEnv({ GROK_PLUGIN_ROOT: '/x', CLAUDECODE: '1' }, INTERACTIVE)).to.equal('grok'));
    });

    describe('empty values', () => {
      it('does not let an empty variable hide the next one', () => {
        expect(guessAgentFromEnv({ CLAUDECODE: '', CLAUDE_CODE: '1' }, INTERACTIVE)).to.equal('claude-code');
        expect(guessAgentFromEnv({ CODEX_THREAD_ID: '', CODEX_SANDBOX: 'seatbelt' }, INTERACTIVE)).to.equal('codex');
        expect(guessAgentFromEnv({ OPENCODE: '', OPENCODE_CLIENT: 'cli' }, INTERACTIVE)).to.equal('opencode');
      });

      it('treats an empty variable as unset', () =>
        expect(guessAgentFromEnv({ CLAUDECODE: '', GEMINI_CLI: '' }, INTERACTIVE)).to.equal(undefined));
    });

    describe('Kiro TERM_PROGRAM', () => {
      it('detects Kiro with no terminal attached', () =>
        expect(guessAgentFromEnv({ TERM_PROGRAM: 'kiro' }, NON_INTERACTIVE)).to.equal('kiro'));

      it('does not tag a human in the Kiro IDE terminal', () =>
        expect(guessAgentFromEnv({ TERM_PROGRAM: 'kiro' }, INTERACTIVE)).to.equal(undefined));

      it('matches TERM_PROGRAM case-insensitively', () =>
        expect(guessAgentFromEnv({ TERM_PROGRAM: 'Kiro' }, NON_INTERACTIVE)).to.equal('kiro'));

      it('reports the agent, not Kiro, when an agent runs in the Kiro terminal', () =>
        expect(guessAgentFromEnv({ TERM_PROGRAM: 'kiro', CLAUDECODE: '1' }, NON_INTERACTIVE)).to.equal('claude-code'));

      it('detects KIRO_AGENT_PATH even with a terminal', () =>
        expect(guessAgentFromEnv({ KIRO_AGENT_PATH: '/x', TERM_PROGRAM: 'kiro' }, INTERACTIVE)).to.equal('kiro'));
    });

    it('does not tag other Cursor host roles', () =>
      expect(guessAgentFromEnv({ CURSOR_EXTENSION_HOST_ROLE: 'user' }, INTERACTIVE)).to.equal(undefined));

    it('matches EDITOR case-insensitively', () =>
      expect(guessAgentFromEnv({ EDITOR: '/opt/Devin/bin/editor' }, INTERACTIVE)).to.equal('devin'));

    it('prefers the agent over the IDE it runs in', () =>
      expect(guessAgentFromEnv({ EDITOR: 'devin-editor', CLAUDECODE: '1' }, INTERACTIVE)).to.equal('claude-code'));

    it('does not tag a human in the Cursor terminal (CURSOR_TRACE_ID is set for every Cursor terminal)', () =>
      expect(guessAgentFromEnv({ CURSOR_TRACE_ID: 'abc' }, INTERACTIVE)).to.equal(undefined));

    it('returns undefined with no signals', () =>
      expect(guessAgentFromEnv({ PATH: '/usr/bin' }, NON_INTERACTIVE)).to.equal(undefined));
  });
});
