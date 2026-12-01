// Update copy (US-082).
export const UPDATE_COPY = {
  ready: (v: string) => `Version ${v} is ready. Restart to update.`,
  restartNow: 'Restart now',
  installing: 'Installing…',
  later: 'Later',
  blocked: 'Finish or leave the live screen first.',
  failed: "The update couldn't be installed. You can keep using this version.",
  upToDate: "You're up to date.",
  checkFailed: "Couldn't check for updates. Try again later.",
  check: 'Check for updates',
  checking: 'Checking…',
  technical: (detail: string) => `Update error: ${detail}`,
} as const;
