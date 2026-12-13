// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {createGarage, MAX_REVISION, serializeGarage, validateGarage} from '../src/garage.js';
import {createLegacyGarage} from '../src/garage-legacy.js';
import {createGarageVault, GARAGE_SLOT} from '../src/garage-vault.js';
import {MAX_VAULT_SEQUENCE, parseVault, serializeVault} from '../src/garage-vault-format.js';
import {championshipRows} from '../src/underground-entry.js';
import {awardClassification, freshCareer, RIVALS} from '../src/underground-rules.js';
import {commitResult, readOrigin} from '../src/underground-save.js';

const generation = '0123456789abcdef'.repeat(2);
const original = {version:2, generation, sequence:7, garage:createGarage(), legacyBackup:createLegacyGarage()};
const award = state => awardClassification(state, {id:'luca'}, [5,0,1,2,3,4]);
const paidCareer = award({garage:original.garage, career:freshCareer()}).career;

function fixture(initial = original) {
  const storage = {
    text:serializeVault(initial), writes:0,
    getItem(key) { assert.equal(key, GARAGE_SLOT); return this.text; },
    setItem(key, value) { assert.equal(key, GARAGE_SLOT); this.writes++; this.text = value; }
  };
  const locks = {
    held:false,
    async request(name, options, run) {
      assert.equal(name, GARAGE_SLOT);
      assert.deepEqual(options, {mode:'exclusive', ifAvailable:true});
      if (this.held) return run(null);
      this.held = true;
      try { return run({name, mode:'exclusive'}); }
      finally { this.held = false; }
    }
  };
  const openGarage = () => createGarageVault({getStorage:() => storage, getLocks:() => locks, eventTarget:null});
  return {storage, locks, openGarage};
}

test('career is optional, inert and strictly validated on garage admission', () => {
  const garage = createGarage();
  assert.equal(serializeGarage(garage), JSON.stringify(garage));
  assert.equal(Object.hasOwn(garage, 'career'), false);
  const input = {...garage, career:structuredClone(freshCareer())};
  const accepted = validateGarage(input);
  input.career.reputation = 100;
  assert.deepEqual(accepted.career, freshCareer());
  assert(Object.isFrozen(accepted.career));
  for (const career of [undefined, null, 3, {...freshCareer(), version:0}, {...freshCareer(), credits:100}]) {
    assert.throws(() => validateGarage({...garage, career}));
  }
  let reads = 0;
  assert.throws(() => validateGarage({...garage, get career() { reads++; return freshCareer(); }}));
  assert.throws(() => validateGarage(Object.defineProperty({...garage}, 'career', {value:freshCareer()})));
  assert.equal(reads, 0);
});

test('opening a career is read-only and cannot initialise, migrate or overwrite a slot', () => {
  const env = fixture(), initial = env.storage.text;
  const origin = readOrigin(env);
  assert.equal(origin.key, generation + '.7.0');
  assert(Object.isFrozen(origin));
  assert.deepEqual(origin.career, freshCareer());
  assert.equal(env.storage.text, initial);
  assert.throws(() => readOrigin({...env, locks:null}), /Web Locks/);
  assert.throws(() => readOrigin({...env, storage:null}), /storage/);
  for (const text of [null, '{', JSON.stringify({version:1, generation, sequence:0, garage:createLegacyGarage()})]) {
    env.storage.text = text;
    assert.throws(() => readOrigin(env), /Garage/);
  }
  assert.equal(env.storage.writes, 0);
});

test('two finishing tabs, duplicate callbacks and forged copies can produce only one payment', async () => {
  const env = fixture();
  const a = readOrigin(env), b = readOrigin(env);
  let calls = 0;
  const pay = state => {
    assert(env.locks.held);
    calls++;
    return award(state);
  };
  assert.equal((await commitResult({...a}, pay)).reason, 'invalid-origin');
  const [paid, duplicate, stale] = await Promise.all([commitResult(a, pay), commitResult(a, pay), commitResult(b, pay)]);
  assert(paid.accepted);
  assert.equal(duplicate.reason, 'invalid-origin');
  assert.equal(stale.reason, 'conflict');
  assert.equal(calls, 1);
  assert.equal(env.storage.writes, 1);
  assert.deepEqual(paid.garage, {...original.garage, revision:1, credits:3040, career:paidCareer});
  assert.deepEqual(parseVault(env.storage.text), {...original, sequence:8, garage:paid.garage});
  assert.equal(readOrigin(env).key, generation + '.8.1');
});

test('Garage imports and changes to any original bytes invalidate in-flight results', async () => {
  const env = fixture(), before = readOrigin(env), vault = env.openGarage();
  vault.load();
  const same = vault.prepareImport(vault.exportSave().text);
  assert((await vault.confirm(same.ticket)).accepted);
  assert.equal((await commitResult(before, award)).reason, 'conflict');
  let calls = 0;
  for (const text of [null, '{', serializeVault({...original, generation:'b'.repeat(32)}),
    serializeVault({...original, garage:{...original.garage, credits:8}}), serializeVault(original) + ' ']) {
    env.storage.text = serializeVault(original);
    const origin = readOrigin(env);
    env.storage.text = text;
    assert.equal((await commitResult(origin, () => { calls++; })).reason, 'conflict');
    assert.equal(env.storage.text, text);
  }
  assert.equal(calls, 0);
  assert.equal(env.storage.writes, 1);
});

test('1,000 synthetic classifications leave a bounded save and reject 2,000 duplicate or stale submissions', async () => {
  const env = fixture();
  const rank = rounds => championshipRows(rounds).findIndex(row => row.driver.id === 5) + 1;
  for (let i = 0; i < 1000; i++) {
    const a = readOrigin(env), b = readOrigin(env);
    const event = i < 500 ? {kind:'cup', id:'cup-' + (i % 4 + 1)}
      : i < 900 ? {kind:'rival', id:RIVALS[i % 5].id}
      : {kind:'derby', id:i % 2 ? 'crucible' : 'iron-pit'};
    const order = Array.from({length:6}, (_,id) => (id + i) % 6);
    const grant = state => awardClassification(state, event, order, rank);
    const paid = await commitResult(a, grant);
    assert(paid.accepted);
    assert.equal((await commitResult(a, grant)).reason, 'invalid-origin');
    assert.equal((await commitResult(b, grant)).reason, 'conflict');
    const {credits, career} = paid.garage;
    assert.equal(credits, a.garage.credits + career.last.credits);
    assert.equal(career.reputation, a.career.reputation + career.last.rep);
  }
  const {garage, sequence} = parseVault(env.storage.text);
  assert.equal(env.storage.writes, 1000);
  assert.equal(garage.revision, 1000);
  assert.equal(sequence, original.sequence + 1000);
  assert.equal(garage.career.starts, 1000);
  assert.equal(garage.career.cups, 125);
  assert.equal(garage.career.beaten, 31);
  assert(Buffer.byteLength(env.storage.text) < 2048);
});

test('a Garage purchase, fitting and confirmed backup restore preserve the earned career', async () => {
  const env = fixture(), vault = env.openGarage();
  vault.load();
  const stale = vault.prepareTransaction({type:'buy', targetId:'lilt', expectedRevision:0});
  assert((await commitResult(readOrigin(env), award)).accepted);
  assert.equal((await vault.confirm(stale.ticket)).reason, 'conflict');
  vault.load();
  const buy = vault.prepareTransaction({type:'buy', targetId:'cinder-two', expectedRevision:1});
  assert((await vault.confirm(buy.ticket)).accepted);
  const install = vault.prepareInstallation({type:'install', ownedVehicleId:'car-000001',
    slot:'engine', partId:'street', expectedRevision:2, tuning:{finalDrive:0,spring:0,damper:0,travel:0,steering:0}});
  assert((await vault.confirm(install.ticket)).accepted);
  assert.deepEqual(vault.view.state.career, paidCareer);
  assert.equal(vault.view.state.credits, 3040 - 600 - 270);
  const backup = vault.exportSave().text;
  const staleOrigin = readOrigin(env);
  assert((await vault.confirm(vault.prepareReset().ticket)).accepted);
  assert(!Object.hasOwn(vault.view.state, 'career'));
  assert((await vault.confirm(vault.prepareImport(backup).ticket)).accepted);
  assert.equal(vault.exportSave().text, backup);
  assert.equal((await commitResult(staleOrigin, award)).reason, 'conflict');
  assert.deepEqual(parseVault(env.storage.text).legacyBackup, original.legacyBackup);
});

test('counter exhaustion and invalid settlement data leave the entire slot unchanged', async () => {
  for (const [initial, reason] of [
    [{...original, sequence:MAX_VAULT_SEQUENCE}, 'sequence-exhausted'],
    [{...original, garage:{...original.garage, revision:MAX_REVISION}}, 'revision-exhausted']
  ]) {
    const env = fixture(initial);
    assert.equal((await commitResult(readOrigin(env), award)).reason, reason);
    assert.equal(env.storage.writes, 0);
  }
  let reads = 0;
  for (const result of [null, {credits:50}, {credits:50, career:null},
    {credits:3040, career:freshCareer()}, {credits:3041, career:paidCareer},
    {credits:3040, career:{...paidCareer, reputation:paidCareer.reputation+1}},
    {credits:100000000, career:paidCareer},
    {credits:50, career:freshCareer(), bays:[]}, {get credits() { reads++; }, career:freshCareer()}]) {
    const env = fixture();
    assert.equal((await commitResult(readOrigin(env), () => result)).reason, 'invalid-result');
    assert.equal(env.storage.writes, 0);
  }
  assert.equal(reads, 0);
});

test('storage faults never promote a payment or allow replay after an ambiguous write', async () => {
  const fail = () => { throw Error('denied'); };
  for (const [reason, change] of [
    ['lock-busy', e => { e.locks.held = true; }],
    ['locks-unavailable', e => { e.locks.request = fail; }],
    ['locks-unavailable', e => { e.locks.request = (name, _, run) => run({name, mode:'shared'}); }],
    ['read-failed', e => { e.storage.getItem = fail; }],
    ['write-failed', e => { e.storage.setItem = fail; }],
    ['verification-failed', e => { e.storage.setItem = () => {}; }]
  ]) {
    const env = fixture(), origin = readOrigin(env);
    change(env);
    assert.deepEqual(await commitResult(origin, award), {accepted:false, reason});
    assert.equal(env.storage.text, serializeVault(original));
  }
  const env = fixture(), origin = readOrigin(env), other = readOrigin(env);
  const {getItem} = env.storage;
  env.storage.getItem = function(key) { return this.writes ? fail() : getItem.call(this, key); };
  assert.equal((await commitResult(origin, award)).reason, 'verification-failed');
  env.storage.getItem = getItem;
  assert.equal((await commitResult(origin, award)).reason, 'invalid-origin');
  assert.equal((await commitResult(other, award)).reason, 'conflict');
  assert.equal(readOrigin(env).garage.credits, 3040);
  assert.equal(env.storage.writes, 1);
  const afterWrite = fixture();
  afterWrite.storage.setItem = function(key, value) { this.text = value; fail(); };
  assert.equal((await commitResult(readOrigin(afterWrite), award)).reason, 'verification-failed');
  assert.equal(readOrigin(afterWrite).garage.credits, 3040);
});
