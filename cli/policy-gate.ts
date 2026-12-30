import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { compare } from '../src/core/regressdiff/compare.ts';
import { makeSample } from '../src/core/regressdiff/pairing.ts';
import { IdSchema } from '../src/core/regressdiff/schema/suite.ts';

const label = z.string().trim().min(1).max(512);
const doc = z.object({ id: IdSchema, terms: z.array(label).min(1), roles: z.array(IdSchema).min(1) }).strict();
const question = z.object({ id: IdSchema, slice: z.enum(['answer','denial','unsupported']), role: IdSchema, query: label, expected: IdSchema.nullable() }).strict();
const dataset = z.object({
  documents: z.array(doc).min(1).max(1000), cases: z.array(question).min(1).max(100),
}).strict();
const amount = z.number().finite().nonnegative().max(1e9);
const observation = z.object({
  id: IdSchema, hit: IdSchema.nullable(), evidence: z.array(IdSchema), ms: amount, usd: amount.nullable(),
}).strict();
const run = z.object({ setting: IdSchema, rows: z.array(observation).max(100) }).strict();
const replay = z.object({ baseline: run, candidate: run }).strict();
type Document = z.infer<typeof doc>;
type Question = z.infer<typeof question>;
type Reading = z.infer<typeof observation> & { examined?: number };

function indexed<T extends {id: string}>(items: T[]) {
  const map = new Map(items.map(item => [item.id, item]));
  if (map.size !== items.length) throw Error('duplicate');
  return map;
}

function retriever(docs: Document[], mode: 'scan' | 'index' | 'truncated') {
  const index = new Map<string, Set<Document>>();
  if (mode !== 'scan') {
    for (const d of mode === 'truncated' ? docs.slice(0, 1) : docs) {
      for (const term of d.terms) {
        const key = term.toLowerCase();
        if (!index.has(key)) index.set(key, new Set());
        index.get(key)!.add(d);
      }
    }
  }
  return ({id, role, query}: Pick<Question, 'id'|'role'|'query'>): Reading => {
    const start = performance.now();
    const words = new Set(query.toLowerCase().split(/\s+/));
    const pool = mode === 'scan' ? docs : new Set([...words].flatMap(w => [...(index.get(w) ?? [])]));
    let hit: string | null = null, score = 0, examined = 0;
    for (const d of pool) {
      if (!d.roles.includes(role)) continue;
      examined++;
      const matches = d.terms.filter(t => words.has(t.toLowerCase())).length;
      if (matches > score || (matches === score && hit !== null && d.id < hit)) {
        score = matches;
        hit = d.id;
      }
    }
    return {id, hit, evidence: hit ? [hit] : [], examined, ms: performance.now() - start, usd: null};
  };
}

function summarize(rows: Reading[]) {
  const sum = (field: 'usd'|'examined') => rows.every(r => r[field] != null)
    ? rows.reduce((s,r) => s + r[field]!, 0) : null;
  return {usd: sum('usd'), examined: sum('examined'), meanMs: rows.reduce((s,r) => s+r.ms,0)/rows.length};
}
const delta = (a: number|null, b: number|null) => a === null || b === null ? null : b-a;

export function gate(input: unknown, mode: 'index'|'truncated'|'replay', records?: unknown) {
  const {documents, cases} = dataset.parse(input);
  const docs = indexed(documents), labels = indexed(cases);
  const paired = mode === 'replay' ? replay.parse(records) : null;
  const baseline = paired?.baseline.setting ?? 'scan', candidate = paired?.candidate.setting ?? mode;
  function side(key: 'baseline'|'candidate', method: 'scan'|'index'|'truncated'): Reading[] {
    if (!paired) {
      const search = retriever(documents, method);
      return cases.map(({id, role, query}) => search({id, role, query}));
    }
    const map = indexed(paired[key].rows);
    if (map.size !== labels.size) throw Error('coverage');
    return cases.map(q => {
      const r = map.get(q.id);
      if (!r || (r.hit && !r.evidence.includes(r.hit)) || r.evidence.some(id => !docs.has(id))) throw Error('invalid evidence');
      return r;
    });
  }
  const old = side('baseline','scan'), next = side('candidate',mode === 'truncated' ? mode : 'index');
  const allowed = (q: Question, id: string) => docs.get(id)?.roles.includes(q.role);
  const rows = cases.map((q,i) => {
    if (q.expected && !allowed(q,q.expected)) throw Error('invalid label');
    const slice = q.slice;
    if ((slice === 'answer') !== (q.expected !== null)) throw Error('slice');
    function judge(r: Reading) {
      const unauthorized = r.evidence.some(id => !allowed(q,id));
      const pass = !unauthorized && r.hit === q.expected && (q.expected !== null || !r.evidence.length);
      return {pass, unauthorized, ms:r.ms, usd:r.usd, examined:r.examined ?? null};
    }
    return {id:q.id, role:q.role, slice, baseline:judge(old[i]), candidate:judge(next[i])};
  });
  const suite = {id:'policy',name:'Policy retrieval',tasks:rows.map(r => ({
    id:r.id, category:'constraint', messages:[{role:'user',content:r.id}], independent_tool_calls:false, tools:[],
    checks:[{id:'authorized-match',type:'equals',params:{field:'text',value:'pass'}}],
  }))};
  const samples = rows.flatMap(r => (['old','new'] as const).map(side => {
    const result = side === 'old' ? r.baseline : r.candidate;
    return makeSample('policy',side,{task_id:r.id,sample:1,output:{
      text:result.pass ? 'pass' : 'fail', latency_ms:result.ms, thinking:'', tool_calls:[], tool_calls_original:[],
      usage:null, stop_reason:'end_turn',
    }});
  }));
  const cap = {per_task_median:null,suite_total:null};
  const {decision} = compare({suite,samples,run_id:'policy',owner_id:'offline',
    args:{k:1,old_model:'mock:old',new_model:'mock:new'},
    policy:{max_regressions:0, always_blocking:['equals'],block_preexisting_hazards:true,
      allow_waive_blocking:false,cost_cap:cap,latency_cap:cap}});
  function score(group: typeof rows) {
    const before = group.filter(r => r.baseline.pass).length, after = group.filter(r => r.candidate.pass).length;
    return {n:group.length,before,after,changePP:100*(after-before)/group.length};
  }
  const slices = [...new Set(rows.map(r => r.slice))].map(slice => ({slice,...score(rows.filter(r => r.slice === slice))}));
  const failures = rows.filter(r => !r.candidate.pass);
  const exit = failures.length ? 1 : decision.verdict === 'SAFE_WITH_NOTES' ? 0 : 2;
  const a = summarize(old), b = summarize(next);
  return {exit, verdict:exit === 0 ? 'PASS' : exit === 1 ? 'BLOCK' : 'UNRESOLVED', rules:decision.rules,
    source:paired ? 'recorded' : 'local', baseline,candidate, quality:score(rows), slices,
    failures:failures.map(r=>r.id),newFailures:failures.filter(r=>r.baseline.pass).map(r=>r.id),
    metrics:{baseline:a,candidate:b,delta:{usd:delta(a.usd,b.usd),meanMs:b.meanMs-a.meanMs,examined:delta(a.examined,b.examined)}}, rows};
}
