import { parseItemPath } from '@askfeedback/shared';

// Placeholder shell: reads /c/<code> or /f/<code>. Real phone states (B9-B18) arrive in later sessions.
export function App({ path }: { path: string }) {
  const item = parseItemPath(path);
  return (
    <main className="shell" data-testid="audience-shell" data-kind={item?.kind ?? 'none'} data-code={item?.code ?? ''}>
      <p className="eyebrow">{item ? (item.kind === 'class' ? 'Class Q&A' : 'Event feedback') : 'Ask & Feedback'}</p>
      <h1>{item ? item.code : 'This code doesn’t work'}</h1>
    </main>
  );
}
