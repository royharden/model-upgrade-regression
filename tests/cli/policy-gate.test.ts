import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { gate } from '../../cli/policy-gate.ts';
import fixture from '../../fixtures/policy-cases.json';

const rows = fixture.cases.map(({id,expected}) => ({
  id, hit:expected, evidence:expected ? [expected] : [], usd:0.125 as number|null, ms:10,
}));
const baseline = {setting:'a',rows};
function replay(candidate: typeof rows) {
  return gate(fixture,'replay',{baseline,candidate:{setting:'b',rows:candidate}});
}
describe('policy release', () => {
  it('pairs by ID and aggregates recorded bills and request times', () => {
    const result = replay(rows.map(r=>({...r,ms:8,usd:0.25})).reverse());
    expect(result.exit).toBe(0);
    expect(result.metrics.delta).toEqual({meanMs:-2,usd:1,examined:null});
    expect(replay(rows.map((r,i)=>i?r:{...r,usd:null})).metrics.delta.usd).toBeNull();
  });
  it('blocks hidden evidence under a correct denial and persistent hazards', () => {
    const bad = rows.map(r=>r.id === 'd1' ? {...r,evidence:['bonus']} : r);
    expect(replay(bad)).toMatchObject({exit:1,newFailures:['d1']});
    const same = {setting:'old',rows:bad};
    expect(gate(fixture,'replay',{baseline:same,candidate:{...same,setting:'new'}}))
      .toMatchObject({exit:1,failures:['d1'],newFailures:[]});
  });
  it('rejects incomplete, duplicate, extra and contradictory pairs', () => {
    for (const invalid of [rows.slice(1), [...rows,rows[0]], [rows[1],...rows.slice(1)],
      [{...rows[0],evidence:[]},...rows.slice(1)], [{...rows[0],ms:-1},...rows.slice(1)]])
      expect(()=>replay(invalid)).toThrow();
    expect(()=>gate({...fixture,cases:[]},'index')).toThrow();
    expect(()=>gate({...fixture,cases:[{...fixture.cases[0],expected:'bonus'}]},'index')).toThrow();
  });
  it('truncation removes three permitted hits, while the remaining slices hold', () => {
    const result = gate(fixture,'truncated');
    expect(result.newFailures).toEqual(['h2','m1','m2']);
    expect(result.slices.map(x=>x.changePP)).toEqual([-75,0,0]);
    expect(result.metrics.delta.usd).toBeNull();
    expect(JSON.stringify(result)).not.toContain('holiday');
  });
  it.each([['index',0],['truncated',1],['invalid',2]] as const)('propagates %s to the process', (mode,exit) => {
    const child = spawnSync(process.execPath,['--import','tsx','cli/gate.ts',mode],{encoding:'utf8'});
    expect(child.status).toBe(exit);
    if (exit !== 2) expect(JSON.parse(child.stdout).exit).toBe(exit);
    else expect(child.stdout).toBe('');
  },30000);
});
