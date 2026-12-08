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
import { detectAgent, guessAgentFromEnv } from '../src/detectAgent.js';

// Tests pass env explicitly so the host process (which may itself be an agent) never leaks in.
describe('detectAgent', () => {
  describe('priority order', () => {
    it('sends AI_AGENT as is, even over tool-specific env vars', () => {
      expect(detectAgent({ AI_AGENT: 'claude-code_2-1-332_agent', CODEX_THREAD_ID: 'x' })).to.deep.equal({
        agentHarness: 'claude-code_2-1-332_agent',
      });
    });

    it('does not change the AI_AGENT value', () => {
      expect(detectAgent({ AI_AGENT: 'GitHub_Copilot_VSCode_Agent' }).agentHarness).to.equal(
        'GitHub_Copilot_VSCode_Agent'
      );
    });

    it('infers from tool-specific env vars when AI_AGENT is not set', () => {
      expect(detectAgent({ CODEX_THREAD_ID: 'abc' }).agentHarness).to.equal('codex');
    });

    it('trims surrounding whitespace from AI_AGENT', () => {
      expect(detectAgent({ AI_AGENT: ' claude-code ' }).agentHarness).to.equal('claude-code');
    });

    it('caps AI_AGENT at 64 characters', () => {
      expect(detectAgent({ AI_AGENT: 'a'.repeat(500) }).agentHarness).to.equal('a'.repeat(64));
    });

    it('does not cut values at or under 64 characters', () => {
      expect(detectAgent({ AI_AGENT: 'b'.repeat(64) }).agentHarness).to.equal('b'.repeat(64));
    });

    it('trims before capping, so leading spaces do not use up the limit', () => {
      expect(detectAgent({ AI_AGENT: `${' '.repeat(10)}${'c'.repeat(70)}` }).agentHarness).to.equal('c'.repeat(64));
    });

    it('treats empty or whitespace-only AI_AGENT as unset', () => {
      expect(detectAgent({ AI_AGENT: '', CODEX_THREAD_ID: 'abc' }).agentHarness).to.equal('codex');
      expect(detectAgent({ AI_AGENT: '   ', CODEX_THREAD_ID: 'abc' }).agentHarness).to.equal('codex');
    });

    it('returns undefined when there is no agent signal', () => {
      expect(detectAgent({ PATH: '/usr/bin' })).to.deep.equal({ agentHarness: undefined });
    });
  });

  describe('guessAgentFromEnv', () => {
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
      [{ OPENCODE: '1' }, 'opencode'],
      [{ OPENCODE_CLIENT: 'cli' }, 'opencode'],
    ];
    cases.forEach(([env, expected]) => {
      it(`${Object.keys(env)[0]} -> ${expected}`, () => expect(guessAgentFromEnv(env)).to.equal(expected));
    });

    describe('ordering', () => {
      it('reports Grok, not claude-code, when Grok sets Claude compatibility markers', () =>
        expect(guessAgentFromEnv({ GROK_PLUGIN_ROOT: '/x', CLAUDECODE: '1' })).to.equal('grok'));
    });

    describe('empty values', () => {
      it('does not let an empty variable hide the next one', () => {
        expect(guessAgentFromEnv({ CLAUDECODE: '', CLAUDE_CODE: '1' })).to.equal('claude-code');
        expect(guessAgentFromEnv({ CODEX_THREAD_ID: '', CODEX_SANDBOX: 'seatbelt' })).to.equal('codex');
        expect(guessAgentFromEnv({ OPENCODE: '', OPENCODE_CLIENT: 'cli' })).to.equal('opencode');
      });

      it('treats an empty variable as unset', () =>
        expect(guessAgentFromEnv({ CLAUDECODE: '', GEMINI_CLI: '' })).to.equal(undefined));
    });

    it('does not tag other Cursor host roles', () =>
      expect(guessAgentFromEnv({ CURSOR_EXTENSION_HOST_ROLE: 'user' })).to.equal(undefined));

    it('does not tag a human whose editor path contains an agent name', () =>
      expect(guessAgentFromEnv({ EDITOR: '/Users/devinsmith/.local/bin/nvim' })).to.equal(undefined));

    it('does not tag a human in the Cursor terminal (CURSOR_TRACE_ID is set for every Cursor terminal)', () =>
      expect(guessAgentFromEnv({ CURSOR_TRACE_ID: 'abc' })).to.equal(undefined));

    it('returns undefined with no signals', () => expect(guessAgentFromEnv({ PATH: '/usr/bin' })).to.equal(undefined));
  });
});
