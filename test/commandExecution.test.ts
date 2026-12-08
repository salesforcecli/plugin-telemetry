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

import fs from 'node:fs/promises';
import path from 'node:path';
import type { Command } from '@oclif/core';
import { Interfaces, Performance } from '@oclif/core';
import type { Connection, Org } from '@salesforce/core';
import { stubInterface, stubMethod } from '@salesforce/ts-sinon';
import { expect } from 'chai';
import sinon from 'sinon';
import { classifyAccessToken, classifyKnownClientId, CommandExecution } from '../src/commandExecution.js';
import { MyCommand } from './helpers/myCommand.js';
import { MyArgCommand } from './helpers/myArgCommand.js';
import { MyOrgCommand, orgFlagState } from './helpers/myOrgCommand.js';

describe('toJson', () => {
  const sandbox = sinon.createSandbox();

  beforeEach(() => {
    stubMethod(sandbox, Performance, 'oclifPerf').get(() => ({
      runTime: 0,
      initTime: 0,
      configLoadTime: 0,
      commandLoadTime: 0,
      corePluginsLoadTime: 0,
      userPluginsLoadTime: 0,
      linkedPluginsLoadTime: 0,
      hookRunTimes: {
        init: { total: 0 },
        prerun: { total: 0 },
        postrun: { total: 0 },
      },
    }));
    process.env = {};
  });

  afterEach(() => {
    sandbox.restore();
  });

  it('shows event name', async () => {
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      argv: [],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.eventName).to.equal('COMMAND_EXECUTION');
  });

  it('includes AI agent fields', async () => {
    process.env = { AI_AGENT: 'claude-code' };
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({ argv: [], command: MyCommand, config });
    const actual = execution.toJson();

    expect(actual.agentHarness).to.equal('claude-code');
  });

  it('leaves agentHarness undefined when no agent is detected', async () => {
    process.env = {};
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({ argv: [], command: MyCommand, config });
    const actual = execution.toJson();

    expect(actual.agentHarness).to.equal(undefined);
  });

  it('shows flags', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      argv: ['--flag', '-t=asdf'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.specifiedFlags).to.equal('flag t');
    expect(actual.specifiedFlagFullNames).to.equal('flag test');
  });

  it('shows deprecated chars as chars', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      // -i is deprecated
      argv: ['--flag', '-i="abc"'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.deprecatedFlagsUsed).to.equal('i');
    expect(actual.specifiedFlags).to.equal('flag valid');
    expect(actual.specifiedFlagFullNames).to.equal('flag valid');
  });

  it('calculated Agent MD used', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution1 = await CommandExecution.create({
      argv: ['-m', 'Agent:my'],
      command: MyCommand,
      config,
    });
    const actual1 = execution1.toJson();
    expect(actual1.agentPseudoTypeUsed).to.be.true;
    // long flag
    const execution2 = await CommandExecution.create({
      argv: ['--metadata', 'Agent:my'],
      command: MyCommand,
      config,
    });
    const actual2 = execution2.toJson();

    expect(actual2.agentPseudoTypeUsed).to.be.true;

    // no flag = false
    const execution3 = await CommandExecution.create({
      argv: [''],
      command: MyCommand,
      config,
    });
    const actual3 = execution3.toJson();

    expect(actual3.agentPseudoTypeUsed).to.be.false;

    // value = false
    const execution4 = await CommandExecution.create({
      argv: ['--metadata', 'ApexClass:myAgent'],
      command: MyCommand,
      config,
    });
    const actual4 = execution4.toJson();

    expect(actual4.agentPseudoTypeUsed).to.be.false;

    // agent used second
    const execution5 = await CommandExecution.create({
      argv: ['--metadata', 'ApexClass:myAgent', '--metadata', 'Agent'],
      command: MyCommand,
      config,
    });
    const actual5 = execution5.toJson();

    expect(actual5.agentPseudoTypeUsed).to.be.true;
  });

  it('shows multiple deprecated chars as chars', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      // -i and -o are deprecated
      argv: ['--flag', '-i="abc"', '-o="why"'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.deprecatedFlagsUsed).to.equal('i o');
    expect(actual.specifiedFlags).to.equal('flag newflag valid');
    expect(actual.specifiedFlagFullNames).to.equal('flag newflag valid');
  });

  it('shows deprecated flags as flags', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      // --invalid is deprecated
      argv: ['--flag', '--invalid="abc"'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.deprecatedFlagsUsed).to.equal('invalid');
    expect(actual.specifiedFlags).to.equal('flag valid');
    expect(actual.specifiedFlagFullNames).to.equal('flag valid');
  });

  it('shows multiple deprecated flags as flags', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      // --invalid and --oldflag are deprecated
      argv: ['--flag', '--invalid="abc"', '--oldflag="why"'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.deprecatedFlagsUsed).to.equal('invalid oldflag');
    expect(actual.specifiedFlags).to.equal('flag newflag valid');
    expect(actual.specifiedFlagFullNames).to.equal('flag newflag valid');
    expect(actual.argKeys).to.equal('');
  });

  it('shows multiple deprecated flags and chars as flags and chars', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      // --invalid and -o are deprecated
      argv: ['--flag', '--invalid="abc"', '-o="why"'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.deprecatedFlagsUsed).to.equal('invalid o');
    expect(actual.specifiedFlags).to.equal('flag newflag valid');
    expect(actual.specifiedFlagFullNames).to.equal('flag newflag valid');
  });

  it('shows captures deprecated alias usage', async () => {
    process.env.CI = 'true';
    // call with deprecated alias
    process.argv = ['path/to/my/node', 'path/to/sf', 'deprecated:alias', '--oldflag="why"'];
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      argv: ['--oldflag="why"'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();
    expect(actual.specifiedFlags).to.equal('newflag');
    expect(actual.specifiedFlagFullNames).to.equal('newflag');
    expect(actual.deprecatedFlagsUsed).to.equal('oldflag');
    expect(actual.deprecatedCommandUsed).to.equal('deprecated:alias');
  });

  it('does not capture flags that have a default value but were not specified by the user', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});

    // the `test` command has `user` flag that sets a default value
    // we run this command with no flags to ensure only flags specified (typed by user) are captured in telemetry
    const execution = await CommandExecution.create({
      argv: [],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();
    expect(actual.specifiedFlags).to.equal('');
    expect(actual.specifiedFlagFullNames).to.equal('');
    expect(actual.deprecatedFlagsUsed).to.equal('');
  });

  it('captures flag if used non-deprecated alias', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});

    // flag name: "blue"
    // flag alias: "bleu"
    // non-deprecated alias
    const execution = await CommandExecution.create({
      argv: ['--bleu', 'test'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();
    expect(actual.specifiedFlags).to.equal('blue');
    expect(actual.specifiedFlagFullNames).to.equal('blue');
    expect(actual.deprecatedFlagsUsed).to.equal('');
  });

  it('captures flag if used non-deprecated char alias', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});

    // flag name: "red"
    // flag char: "r"
    // flag char alias: "e"
    // non-deprecated alias
    const execution = await CommandExecution.create({
      argv: ['-e', 'test'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();
    expect(actual.specifiedFlags).to.equal('red');
    expect(actual.specifiedFlagFullNames).to.equal('red');
    expect(actual.deprecatedFlagsUsed).to.equal('');
    expect(actual.argKeys).to.equal('');
  });

  it('shows short help flag', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      argv: ['-h'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.specifiedFlags).to.equal('h');
    expect(actual.specifiedFlagFullNames).to.equal('help');
  });

  it('shows long help flag', async () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    const execution = await CommandExecution.create({
      argv: ['--help'],
      command: MyCommand,
      config,
    });
    const actual = execution.toJson();

    expect(actual.specifiedFlags).to.equal('help');
    expect(actual.specifiedFlagFullNames).to.equal('help');
    expect(actual.argKeys).to.equal('');
  });

  describe('args', () => {
    process.env.CI = 'true';
    const config = stubInterface<Interfaces.Config>(sandbox, {});
    it('captures args keys', async () => {
      const execution = await CommandExecution.create({
        argv: ['--flag', '-t=asdf', 'foo=bar'],
        command: MyArgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.specifiedFlags).to.equal('flag t');
      expect(actual.specifiedFlagFullNames).to.equal('flag test');
      expect(actual.argKeys).to.equal('foo');
    });

    it('captures multiple arg keys', async () => {
      const execution = await CommandExecution.create({
        argv: ['--flag', '-t=asdf', 'foo=bar', 'baz=qux'],
        command: MyArgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.specifiedFlags).to.equal('flag t');
      expect(actual.specifiedFlagFullNames).to.equal('flag test');
      expect(actual.argKeys).to.equal('baz foo');
    });
  });

  describe('O11y / PDP config', () => {
    const pluginRoot = path.join('/tmp', 'plugin-telemetry-test-o11y');

    it('toJson includes O11y fields when plugin has root and package.json has O11y config', async () => {
      process.env.CI = 'true';
      const readFileStub = sandbox.stub(fs, 'readFile').resolves(
        JSON.stringify({
          enableO11y: true,
          o11yUploadEndpoint: 'https://example.com',
          productFeatureId: 'aJCEE0000000mHP4AY',
        })
      );
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const commandWithPlugin = {
        ...MyCommand,
        plugin: { name: 'testPlugin', version: '1.0.0', root: pluginRoot },
      } as unknown as Partial<Command.Class>;
      const execution = await CommandExecution.create({
        argv: [],
        command: commandWithPlugin,
        config,
      });
      const actual = execution.toJson();

      expect(readFileStub.calledOnce).to.be.true;
      expect(readFileStub.firstCall.args[0]).to.equal(path.join(pluginRoot, 'package.json'));
      expect(actual.enableO11y).to.equal(true);
      expect(actual.o11yUploadEndpoint).to.equal('https://example.com');
      expect(actual.productFeatureId).to.equal('aJCEE0000000mHP4AY');
    });

    it('toJson includes productFeatureId override from package.json', async () => {
      process.env.CI = 'true';
      const customProductFeatureId = 'aJCcustomPlugin123';
      sandbox.stub(fs, 'readFile').resolves(
        JSON.stringify({
          enableO11y: true,
          o11yUploadEndpoint: 'https://custom.example.com',
          productFeatureId: customProductFeatureId,
        })
      );
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const commandWithPlugin = {
        ...MyCommand,
        plugin: { name: 'testPlugin', version: '1.0.0', root: pluginRoot },
      } as unknown as Partial<Command.Class>;
      const execution = await CommandExecution.create({
        argv: [],
        command: commandWithPlugin,
        config,
      });
      const actual = execution.toJson();

      expect(actual.productFeatureId).to.equal(customProductFeatureId);
      expect(actual.o11yUploadEndpoint).to.equal('https://custom.example.com');
    });

    it('toJson omits or has undefined O11y fields when plugin has no root', async () => {
      process.env.CI = 'true';
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: [],
        command: MyCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.enableO11y).to.equal(undefined);
      expect(actual.o11yUploadEndpoint).to.equal(undefined);
      expect(actual.productFeatureId).to.equal(undefined);
    });

    it('toJson does not throw and O11y fields remain undefined when package.json read fails', async () => {
      process.env.CI = 'true';
      sandbox.stub(fs, 'readFile').rejects(new Error('ENOENT'));
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const commandWithPlugin = {
        ...MyCommand,
        plugin: { name: 'testPlugin', version: '1.0.0', root: pluginRoot },
      } as unknown as Partial<Command.Class>;
      const execution = await CommandExecution.create({
        argv: [],
        command: commandWithPlugin,
        config,
      });
      const actual = execution.toJson();

      expect(actual.enableO11y).to.equal(undefined);
      expect(actual.o11yUploadEndpoint).to.equal(undefined);
      expect(actual.productFeatureId).to.equal(undefined);
    });
  });

  describe('classifyAccessToken', () => {
    it('classifies a JWT-shaped access token as jwt', () => {
      expect(
        classifyAccessToken(
          'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwiaWF0IjoxNTE2MjM5MDIyfQ.signaturepart'
        )
      ).to.equal('jwt');
    });

    it('classifies an opaque access token as opaque', () => {
      expect(classifyAccessToken('00D5f000000abcd!AQEAQxyz.longtail')).to.equal('opaque');
    });

    it('classifies a non-matching string as unknown', () => {
      expect(classifyAccessToken('this-is-not-a-real-token')).to.equal('unknown');
    });

    it('returns undefined for an empty string', () => {
      expect(classifyAccessToken('')).to.equal(undefined);
    });

    it('returns undefined for undefined', () => {
      expect(classifyAccessToken(undefined)).to.equal(undefined);
    });
  });

  describe('orgAccessTokenType / devhubAccessTokenType', () => {
    afterEach(() => {
      orgFlagState.targetOrg = undefined;
      orgFlagState.targetDevHub = undefined;
    });

    const fakeOrgWithToken = (accessToken: string): Org => {
      const connection = stubInterface<Connection>(sandbox, {
        getConnectionOptions: () => ({ accessToken }),
        getApiVersion: () => '62.0',
      });
      return stubInterface<Org>(sandbox, {
        getConnection: () => connection,
        getOrgId: () => '00D000000000000EAA',
        getUsername: () => 'me@example.com',
      }) as unknown as Org;
    };

    it('sets orgAccessTokenType to jwt when the target-org token is JWT-shaped', async () => {
      process.env.CI = 'true';
      orgFlagState.targetOrg = fakeOrgWithToken(
        'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwiaWF0IjoxNTE2MjM5MDIyfQ.signaturepart'
      );
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-org', 'myOrg'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgAccessTokenType).to.equal('jwt');
    });

    it('sets orgAccessTokenType to opaque when the target-org token is opaque', async () => {
      process.env.CI = 'true';
      orgFlagState.targetOrg = fakeOrgWithToken('00D5f000000abcd!AQEAQxyz.longtail');
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-org', 'myOrg'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgAccessTokenType).to.equal('opaque');
    });

    it('sets devhubAccessTokenType to jwt when the target-dev-hub token is JWT-shaped', async () => {
      process.env.CI = 'true';
      orgFlagState.targetDevHub = fakeOrgWithToken(
        'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwiaWF0IjoxNTE2MjM5MDIyfQ.signaturepart'
      );
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-dev-hub', 'myHub'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.devhubAccessTokenType).to.equal('jwt');
    });

    it('sets devhubAccessTokenType to opaque when the target-dev-hub token is opaque', async () => {
      process.env.CI = 'true';
      orgFlagState.targetDevHub = fakeOrgWithToken('00D5f000000abcd!AQEAQxyz.longtail');
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-dev-hub', 'myHub'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.devhubAccessTokenType).to.equal('opaque');
    });

    it('leaves orgAccessTokenType and devhubAccessTokenType undefined when there is no resolved org/dev-hub', async () => {
      process.env.CI = 'true';
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: [],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgAccessTokenType).to.equal(undefined);
      expect(actual.devhubAccessTokenType).to.equal(undefined);
    });

    it('leaves orgAccessTokenType undefined when the resolved org has no access token in memory', async () => {
      process.env.CI = 'true';
      const connection = stubInterface<Connection>(sandbox, {
        getConnectionOptions: () => ({}),
        getApiVersion: () => '62.0',
      });
      orgFlagState.targetOrg = stubInterface<Org>(sandbox, {
        getConnection: () => connection,
        getOrgId: () => '00D000000000000EAA',
        getUsername: () => 'me@example.com',
      }) as unknown as Org;
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-org', 'myOrg'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgAccessTokenType).to.equal(undefined);
    });
  });

  describe('classifyKnownClientId', () => {
    it('maps the PlatformCLI client id to PlatformCLI', () => {
      expect(classifyKnownClientId('PlatformCLI')).to.equal('PlatformCLI');
    });

    it('maps the CodeBuilder client id to CodeBuilder', () => {
      expect(classifyKnownClientId('CodeBuilder')).to.equal('CodeBuilder');
    });

    it('returns undefined for a custom (non-allowlisted) client id', () => {
      expect(classifyKnownClientId('3MVG9custom.connected.app.consumer.key')).to.equal(undefined);
    });

    it('returns undefined for an empty string', () => {
      expect(classifyKnownClientId('')).to.equal(undefined);
    });

    it('returns undefined for undefined', () => {
      expect(classifyKnownClientId(undefined)).to.equal(undefined);
    });
  });

  describe('orgKnownClientId / devhubKnownClientId', () => {
    afterEach(() => {
      orgFlagState.targetOrg = undefined;
      orgFlagState.targetDevHub = undefined;
    });

    const fakeOrgWithClientId = (clientId?: string): Org => {
      const connection = stubInterface<Connection>(sandbox, {
        getConnectionOptions: () => ({}),
        getAuthInfoFields: () => (clientId ? { clientId } : {}),
        getApiVersion: () => '62.0',
      });
      return stubInterface<Org>(sandbox, {
        getConnection: () => connection,
        getOrgId: () => '00D000000000000EAA',
        getUsername: () => 'me@example.com',
      }) as unknown as Org;
    };

    it('sets orgKnownClientId to PlatformCLI when the target-org uses the default CLI connected app', async () => {
      process.env.CI = 'true';
      orgFlagState.targetOrg = fakeOrgWithClientId('PlatformCLI');
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-org', 'myOrg'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgKnownClientId).to.equal('PlatformCLI');
    });

    it('sets orgKnownClientId to CodeBuilder when the target-org uses the Code Builder connected app', async () => {
      process.env.CI = 'true';
      orgFlagState.targetOrg = fakeOrgWithClientId('CodeBuilder');
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-org', 'myOrg'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgKnownClientId).to.equal('CodeBuilder');
    });

    it('leaves orgKnownClientId undefined when the target-org uses a custom connected app', async () => {
      process.env.CI = 'true';
      orgFlagState.targetOrg = fakeOrgWithClientId('3MVG9custom.connected.app.consumer.key');
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-org', 'myOrg'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgKnownClientId).to.equal(undefined);
    });

    it('sets devhubKnownClientId to PlatformCLI when the target-dev-hub uses the default CLI connected app', async () => {
      process.env.CI = 'true';
      orgFlagState.targetDevHub = fakeOrgWithClientId('PlatformCLI');
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-dev-hub', 'myHub'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.devhubKnownClientId).to.equal('PlatformCLI');
    });

    it('leaves orgKnownClientId and devhubKnownClientId undefined when there is no resolved org/dev-hub', async () => {
      process.env.CI = 'true';
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: [],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgKnownClientId).to.equal(undefined);
      expect(actual.devhubKnownClientId).to.equal(undefined);
    });

    it('leaves orgKnownClientId undefined when the resolved org has no clientId in memory', async () => {
      process.env.CI = 'true';
      orgFlagState.targetOrg = fakeOrgWithClientId();
      const config = stubInterface<Interfaces.Config>(sandbox, {});
      const execution = await CommandExecution.create({
        argv: ['--target-org', 'myOrg'],
        command: MyOrgCommand,
        config,
      });
      const actual = execution.toJson();

      expect(actual.orgKnownClientId).to.equal(undefined);
    });
  });
});
