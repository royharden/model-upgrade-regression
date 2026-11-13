import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { main, type CompareIO } from '../../cli/compare.ts';

function capture() {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io: CompareIO = {
    readText: (path) => readFile(path, 'utf8'),
    stdout: (text) => { stdout.push(text); },
    stderr: (text) => { stderr.push(text); },
  };
  return { io, stdout, stderr };
}

const demoArgs = [
  '--suite', 'fixtures/suite.demo.json',
  '--old', 'fixtures/recordings/old.jsonl',
  '--new', 'fixtures/recordings/new.jsonl',
  '--k', '3',
  '--format', 'markdown',
] as const;

describe('bundled demo compare journey', () => {
  it('drives shipped compare and returns BLOCK with exit 1 for the demo fixtures at k=3 markdown', async () => {
    const cap = capture();
    const code = await main(demoArgs, cap.io);
    const report = cap.stdout.join('');
    expect(code).toBe(1);
    expect(report.length).toBeGreaterThan(0);
    expect(report).toContain('BLOCK');
    expect(report).toContain('Raw and effective policy');
  });

  it('returns invalid_input exit 2 for a rejected k before any fixture read', async () => {
    const reads: string[] = [];
    const stdout: string[] = [];
    const io: CompareIO = {
      readText: async (path) => { reads.push(path); return readFile(path, 'utf8'); },
      stdout: (text) => { stdout.push(text); },
      stderr: () => {},
    };
    const code = await main(['--format', 'markdown', '--k', '2'], io);
    expect(code).toBe(2);
    expect(reads).toEqual([]);
    expect(JSON.parse(stdout.join(''))).toMatchObject({ error_kind: 'invalid_input', exit_code: 2 });
  });
});
