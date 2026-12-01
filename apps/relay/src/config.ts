// US-088 config guard. Returns the names of the variables at fault; never their values.
import type { Env } from './env.ts';
import { isDevelopment } from './env.ts';

const LOCALHOST_URL = /^http:\/\/localhost(:\d{1,5})?(\/|$)/;

export function configProblems(env: Env): string[] {
  const problems = new Set<string>();
  // Anything other than `development` is held to the production rules.
  const production = !isDevelopment(env);

  if (production && env.GOOGLE_DRIVER === 'fake') {
    problems.add('ENVIRONMENT');
    problems.add('GOOGLE_DRIVER');
  }

  const url = typeof env.PUBLIC_BASE_URL === 'string' ? env.PUBLIC_BASE_URL : '';
  const urlOk = url.startsWith('https://') || (!production && LOCALHOST_URL.test(url));
  if (!urlOk) problems.add('PUBLIC_BASE_URL');

  if (production && (typeof env.RATE_SALT !== 'string' || env.RATE_SALT === '')) problems.add('RATE_SALT');

  return [...problems];
}
