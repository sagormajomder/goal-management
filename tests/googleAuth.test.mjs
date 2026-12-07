import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const projectRoot = resolve(import.meta.dirname, '..');

let buildDir;
let googleAuth;
let mockState;
let originalLoad;

before(() => {
  buildDir = mkdtempSync(join(tmpdir(), 'goal-google-auth-tests-'));
  execFileSync(
    join(projectRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(projectRoot, 'src', 'types', 'sync.ts'),
      join(projectRoot, 'src', 'utils', 'googleAuth.ts'),
      join(projectRoot, 'expo-env.d.ts'),
      '--outDir',
      buildDir,
      '--module',
      'commonjs',
      '--moduleResolution',
      'bundler',
      '--target',
      'es2022',
      '--esModuleInterop',
      '--strict',
      '--skipLibCheck',
      '--ignoreConfig',
    ],
    { cwd: buildDir, stdio: 'pipe' },
  );

  mockState = {
    activeGetTokensReject: null,
    getTokensCallCount: 0,
    clearCachedCallCount: 0,
    signOutCalls: [],
    appState: 'active',
    appStateListeners: new Set(),
    nextTokensHandler: null,
  };

  originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'react-native') {
      return {
        Platform: { OS: 'android' },
        AppState: {
          get currentState() {
            return mockState.appState;
          },
          addEventListener(_event, cb) {
            mockState.appStateListeners.add(cb);
            return {
              remove() {
                mockState.appStateListeners.delete(cb);
              },
            };
          },
        },
      };
    }

    if (request === '@react-native-google-signin/google-signin') {
      return {
        statusCodes: {
          PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
          IN_PROGRESS: 'ASYNC_OP_IN_PROGRESS',
          SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
        },
        GoogleSignin: {
          configure() {},
          async getTokens() {
            mockState.getTokensCallCount += 1;
            const callIndex = mockState.getTokensCallCount;
            if (mockState.activeGetTokensReject) {
              mockState.activeGetTokensReject(
                new Error(
                  'Warning: previous promise did not settle and was overwritten. You\'ve called "getTokens" while "getTokens" was already in progress and has not completed yet.',
                ),
              );
              mockState.activeGetTokensReject = null;
            }
            return new Promise((resolveToken, rejectToken) => {
              mockState.activeGetTokensReject = rejectToken;
              const settleResolve = (val) => {
                if (mockState.activeGetTokensReject === rejectToken) {
                  mockState.activeGetTokensReject = null;
                }
                resolveToken(val);
              };
              const settleReject = (err) => {
                if (mockState.activeGetTokensReject === rejectToken) {
                  mockState.activeGetTokensReject = null;
                }
                rejectToken(err);
              };
              if (mockState.nextTokensHandler) {
                mockState.nextTokensHandler({
                  callIndex,
                  resolve: settleResolve,
                  reject: settleReject,
                });
              } else {
                setTimeout(() => settleResolve({ accessToken: 'tok_default', idToken: null }), 15);
              }
            });
          },
          async clearCachedAccessToken() {
            mockState.clearCachedCallCount += 1;
          },
          async signOut() {
            mockState.signOutCalls.push('signOut');
          },
          async revokeAccess() {
            mockState.signOutCalls.push('revokeAccess');
          },
        },
      };
    }

    return originalLoad.apply(this, arguments);
  };

  googleAuth = require(join(buildDir, 'utils', 'googleAuth.js'));
});

after(() => {
  if (originalLoad) {
    Module._load = originalLoad;
  }
  if (buildDir) {
    rmSync(buildDir, { recursive: true, force: true });
  }
});

describe('googleAuth getFreshGoogleAccessTokenAsync concurrency', () => {
  it('coalesces concurrent getFreshGoogleAccessTokenAsync(false) calls so native getTokens is never overwritten', async () => {
    mockState.getTokensCallCount = 0;
    mockState.activeGetTokensReject = null;
    mockState.appState = 'active';
    mockState.nextTokensHandler = ({ resolve }) => {
      setTimeout(() => resolve({ accessToken: 'token_single_flight', idToken: null }), 40);
    };

    const [t1, t2, t3] = await Promise.all([
      googleAuth.getFreshGoogleAccessTokenAsync(false),
      googleAuth.getFreshGoogleAccessTokenAsync(false),
      googleAuth.getFreshGoogleAccessTokenAsync(false),
    ]);

    assert.equal(t1, 'token_single_flight');
    assert.equal(t2, 'token_single_flight');
    assert.equal(t3, 'token_single_flight');
    assert.equal(mockState.getTokensCallCount, 1);
  });

  it('serializes forceRefresh=true behind an in-flight getTokens call without overlapping native calls', async () => {
    mockState.getTokensCallCount = 0;
    mockState.clearCachedCallCount = 0;
    mockState.activeGetTokensReject = null;
    mockState.appState = 'active';

    mockState.nextTokensHandler = ({ callIndex, resolve }) => {
      const tokenValue =
        callIndex === 1
          ? 'stale_token'
          : callIndex === 2
            ? 'stale_token_before_clear'
            : 'fresh_token_after_clear';
      setTimeout(() => resolve({ accessToken: tokenValue, idToken: null }), 25);
    };

    const pNormal = googleAuth.getFreshGoogleAccessTokenAsync(false);
    const pRefresh = googleAuth.getFreshGoogleAccessTokenAsync(true);

    const [normalToken, refreshedToken] = await Promise.all([pNormal, pRefresh]);
    assert.equal(normalToken, 'stale_token');
    assert.equal(refreshedToken, 'fresh_token_after_clear');
    assert.equal(mockState.clearCachedCallCount, 1);
    assert.equal(mockState.getTokensCallCount, 3);
  });

  it('waits for AppState active when getTokens rejects with foreground/activity error and retries cleanly', async () => {
    mockState.getTokensCallCount = 0;
    mockState.activeGetTokensReject = null;
    mockState.appState = 'background';

    mockState.nextTokensHandler = ({ callIndex, resolve, reject }) => {
      if (callIndex === 1) {
        setTimeout(
          () =>
            reject(
              new Error('Cannot attempt recovery auth because app is not in foreground.'),
            ),
          10,
        );
      } else {
        setTimeout(() => resolve({ accessToken: 'token_after_foreground', idToken: null }), 10);
      }
    };

    const promise = googleAuth.getFreshGoogleAccessTokenAsync(false);

    setTimeout(() => {
      mockState.appState = 'active';
      for (const listener of mockState.appStateListeners) {
        listener('active');
      }
    }, 50);

    const token = await promise;
    assert.equal(token, 'token_after_foreground');
    assert.equal(mockState.getTokensCallCount, 2);
  });
});

describe('googleAuth signOutGoogleAsync', () => {
  it('calls signOut without revokeAccess when revoke is false', async () => {
    mockState.signOutCalls = [];
    await googleAuth.signOutGoogleAsync(false);
    assert.deepEqual(mockState.signOutCalls, ['signOut']);
  });

  it('revokes OAuth access before signing out when revoke is true', async () => {
    mockState.signOutCalls = [];
    await googleAuth.signOutGoogleAsync(true);
    assert.deepEqual(mockState.signOutCalls, ['revokeAccess', 'signOut']);
  });
});
