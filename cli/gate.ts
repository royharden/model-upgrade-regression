import { readFileSync } from 'node:fs';
import { gate } from './policy-gate.ts';

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
try {
  const [mode = 'index', file = 'fixtures/policy-cases.json', recording, ...extra] = process.argv.slice(2);
  if ((mode !== 'index' && mode !== 'truncated' && mode !== 'replay') ||
      (mode === 'replay') !== (recording !== undefined) || extra.length) throw Error();
  const report = gate(read(file), mode, recording === undefined ? undefined : read(recording));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.exit;
} catch {
  console.error('Gate unavailable (2). Check inputs: index|truncated [cases.json] or replay cases.json pair.json');
  process.exitCode = 2;
}
