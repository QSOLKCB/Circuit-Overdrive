// SPDX-License-Identifier: Apache-2.0
import {garageRecord} from './garage-data.js';
import {MAX_REVISION, validateGarage} from './garage.js';
import {GARAGE_SLOT} from './garage-vault.js';
import {MAX_VAULT_SEQUENCE, parseVault, serializeVault} from './garage-vault-format.js';
import {freshCareer} from './underground-rules.js';

// A link identifies a save revision. Only a live event holding the original
// snapshot can submit a result. Never reconstruct a settlement from a URL.
const origins = new WeakMap();
const reject = reason => Object.freeze({accepted:false, reason});

export function readOrigin(options = {}) {
  let storage, locks, raw;
  try {
    storage = Object.hasOwn(options, 'storage') ? options.storage : globalThis.localStorage;
    locks = Object.hasOwn(options, 'locks') ? options.locks : globalThis.navigator?.locks;
    raw = storage.getItem(GARAGE_SLOT);
  } catch {
    throw Error('Allow local browser storage to load your Garage.');
  }
  if (raw === null) throw Error('Create a save in The Garage to enter the Underground.');
  let vault;
  try { vault = parseVault(raw); }
  catch { throw Error('Open The Garage and restore a valid save before entering.'); }
  if (vault.version !== 2) throw Error('Open The Garage and confirm your save migration first.');
  if (typeof locks?.request !== 'function') {
    throw Error('Career events require Web Locks. Open the game on localhost or HTTPS.');
  }
  const {garage, generation, sequence} = vault;
  const career = Object.hasOwn(garage, 'career') ? garage.career : freshCareer();
  const key = [generation, sequence, garage.revision].join('.');
  const origin = Object.freeze({garage, career, key});
  origins.set(origin, {vault, raw, storage, locks});
  return origin;
}

// The trusted race rules supply a synchronous transition. No await separates
// the comparison, reward calculation, single vault write and its verification.
export async function commitResult(origin, transition) {
  const saved = origins.get(origin);
  if (!saved) return reject('invalid-origin');
  origins.delete(origin);
  const {vault, raw, storage, locks} = saved;
  try {
    return await locks.request(GARAGE_SLOT, {mode:'exclusive', ifAvailable:true}, lock => {
      if (!lock) return reject('lock-busy');
      if (lock.name !== GARAGE_SLOT || lock.mode !== 'exclusive') return reject('locks-unavailable');
      try { if (storage.getItem(GARAGE_SLOT) !== raw) return reject('conflict'); }
      catch { return reject('read-failed'); }
      if (vault.sequence === MAX_VAULT_SEQUENCE) return reject('sequence-exhausted');
      if (vault.garage.revision === MAX_REVISION) return reject('revision-exhausted');
      let garage, next;
      try {
        const result = transition({garage:vault.garage, career:origin.career});
        const {credits, career} = garageRecord(result, ['credits', 'career'], 'Career settlement');
        garage = validateGarage({...vault.garage, credits, career, revision:vault.garage.revision + 1});
        const paid = garage.career;
        if (paid.starts !== origin.career.starts + 1 ||
            paid.reputation !== origin.career.reputation + paid.last.rep ||
            garage.credits !== vault.garage.credits + paid.last.credits) return reject('invalid-result');
        next = serializeVault({...vault, garage, sequence:vault.sequence + 1});
      } catch { return reject('invalid-result'); }
      try { storage.setItem(GARAGE_SLOT, next); }
      catch {
        try { if (storage.getItem(GARAGE_SLOT) === raw) return reject('write-failed'); }
        catch { /* The result of the attempted write is unknown. */ }
        return reject('verification-failed');
      }
      // An ambiguous write may already have paid. Never roll it back or retry
      // on a newer revision. The player can inspect the last result on reload.
      try { if (storage.getItem(GARAGE_SLOT) !== next) return reject('verification-failed'); }
      catch { return reject('verification-failed'); }
      return Object.freeze({accepted:true, garage});
    });
  } catch { return reject('locks-unavailable'); }
}
