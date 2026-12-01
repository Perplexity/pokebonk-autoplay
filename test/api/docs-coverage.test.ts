import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { API_ERROR_CODES } from '../../packages/api/src/errors.ts';
import { PROFILE_FIELDS_READ } from '../../packages/api/src/profile.ts';

// Every exported name of the package, every field of its types, every error code, every kind of dialog and every
// profile field read must appear in docs/api/*.md, written as code (`name`). A field added without its documentation
// fails here (spec §5; the owner: the documentation MUST be updated whenever the model changes).

const DOCS = resolve('docs/api');
const text = readdirSync(DOCS).filter((f) => f.endsWith('.md')).map((f) => readFileSync(join(DOCS, f), 'utf8')).join('\n');
/** Written as code: in backticks as a whole name (alone, or in a path such as `meta.measured.route`), declared in a code block (`interface X`, `type X`, …), or as a field (`x:`, `x?:`), or used as a type (`: X`). */
const documentedIn = (text: string) => (name: string): boolean => new RegExp(`\`(?:[\\w$]+\\.)*${name}(?![\\w$])`).test(text) || new RegExp(`(?:\\b(?:interface|type|class|function|const)\\s+|:\\s*)${name}\\b|[\\s(\\[{,]${name}[?]?:`).test(text);
const documented = documentedIn(text);

const program = ts.createProgram([resolve('packages/api/src/index.ts')], { allowImportingTsExtensions: true, noEmit: true, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2023 });
const checker = program.getTypeChecker();
const index = checker.getSymbolAtLocation(program.getSourceFile(resolve('packages/api/src/index.ts'))!)!;
const exported = checker.getExportsOfModule(index);

/** The API's own types whose every field is documented (the observation's are in observation.md, by group). */
const TYPES = ['EngineOptions', 'Engine', 'Decision', 'Meta', 'Measured', 'Setup', 'GameHandle', 'Runner', 'RunResult', 'StepEvent', 'DecisionEvent', 'TargetBuild', 'ApiError'];

test('a name counts as documented only whole: not as the start of a longer name', () => {
  const d = (doc: string, name: string) => documentedIn(doc)(name);
  assert.equal(d('`stepExtra`', 'step'), false, 'a longer name');
  assert.equal(d('`step`', 'step'), true);
  assert.equal(d('`runner.step()`', 'step'), true, 'a member, called');
  assert.equal(d('`meta.measured.route`', 'measured'), true, 'inside a path');
  assert.equal(d('`on(\'step\', f)`', 'on'), true);
  assert.equal(d('interface Runner {', 'Runner'), true, 'declared in a code block');
  assert.equal(d('  result: RunResult | null;', 'result'), true, 'a field in a code block');
});

test('every exported name of the package is documented', () => {
  const missing = exported.map((s) => s.getName()).filter((n) => !documented(n));
  assert.deepEqual(missing, []);
});

test('every field of the API\'s types is documented', () => {
  const missing: string[] = [];
  for (const name of TYPES) {
    const sym = exported.find((s) => s.getName() === name);
    assert.ok(sym, `${name} is exported`);
    const target = sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
    const type = checker.getDeclaredTypeOfSymbol(target);
    for (const p of checker.getPropertiesOfType(type)) {
      if (name === 'ApiError' && ['message', 'name', 'stack', 'cause'].includes(p.getName())) continue;
      if (!documented(p.getName())) missing.push(`${name}.${p.getName()}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every error code, every kind of dialog and every profile field read is documented', () => {
  const kinds = ['levelup', 'evolution', 'item', 'itemChoice', 'blessing', 'seals', 'sanctuaryPath', 'leaveSanctuary', 'overtimeStart', 'overtimeOffer', 'trade', 'shop', 'ditto', 'party', 'shinySwap', 'relic', 'dojo', 'dojoPrize', 'slots', 'forget', 'lesson', 'fusion', 'shopSell'];
  const errors = readFileSync(join(DOCS, 'errors.md'), 'utf8'), decisions = readFileSync(join(DOCS, 'decisions.md'), 'utf8'), inputs = readFileSync(join(DOCS, 'inputs.md'), 'utf8');
  assert.deepEqual(API_ERROR_CODES.filter((c) => !errors.includes('`' + c + '`')), []);
  assert.deepEqual(kinds.filter((k) => !decisions.includes('## `' + k + '`')), [], 'a section per kind');
  assert.deepEqual(PROFILE_FIELDS_READ.filter((f) => !inputs.includes('| `' + f + '`')), [], 'a row per field');
});
