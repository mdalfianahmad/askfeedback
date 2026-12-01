import { mockIPC, clearMocks } from '@tauri-apps/api/mocks';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App.tsx';

afterEach(() => {
  cleanup();
  clearMocks();
});

// Component harness: screens run with mocked Tauri IPC (TESTING.md section 6).
describe('desktop placeholder', () => {
  it('shows the product name and the version read over IPC', async () => {
    mockIPC((cmd) => (cmd === 'plugin:app|version' ? '9.9.9' : undefined));
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Ask & Feedback' })).toBeTruthy();
    expect(await screen.findByText('Version 9.9.9')).toBeTruthy();
  });
});
