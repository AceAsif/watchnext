// Fake firebase/firestore: an in-memory document store with snapshot listeners and batches.
// globalThis.__fs.docs is a Map of 'users/u1/library/goals' -> data. Writes from "another device"
// go through __fs.remoteSet(path, data), which notifies listeners like Firestore would.
const docs = new Map();
const listeners = []; // { path, isCollection, cb }
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const snapOf = (path, pending = false) => ({ id: path.split('/').pop(), exists: () => docs.has(path), data: () => clone(docs.get(path)), metadata: { hasPendingWrites: pending } });
function notify(path, pending, type) {
  for (const l of listeners) {
    if (!l.isCollection && l.path === path) l.cb(snapOf(path, pending));
    if (l.isCollection && path.startsWith(l.path + '/') && path.split('/').length === l.path.split('/').length + 1) {
      const d = snapOf(path, pending);
      l.cb({ docChanges: () => [{ type, doc: d }], forEach: () => {}, metadata: { hasPendingWrites: pending } });
    }
  }
}
globalThis.__fs = {
  docs, writes: [], patches: [], // patches: [path, data] of every update(), to check what was sent
  remoteSet(path, data) { docs.set(path, clone(data)); notify(path, false, 'modified'); },
  remoteDelete(path) { docs.delete(path); notify(path, false, 'removed'); },
  failNextCommit: false,
  failNextSetDoc: false,
  initialCollectionSnapshot: false,
  holdGetDocs: null, // a promise: getDocs waits for it (a slow sign-in pull)
  failNextGetDocs: false,
};
export const doc = (db, ...parts) => ({ path: parts.join('/') });
export const collection = (db, ...parts) => ({ path: parts.join('/'), isCollection: true });
export async function getDoc(ref) { return snapOf(ref.path); }
export async function getDocs(ref) {
  if (globalThis.__fs.holdGetDocs) await globalThis.__fs.holdGetDocs;
  if (globalThis.__fs.failNextGetDocs) { globalThis.__fs.failNextGetDocs = false; throw new Error('offline'); }
  const kids = [...docs.keys()].filter((p) => p.startsWith(ref.path + '/') && p.split('/').length === ref.path.split('/').length + 1);
  const list = kids.map((p) => snapOf(p));
  return { forEach: (f) => list.forEach(f), docs: list };
}
export function onSnapshot(ref, cb) {
  const l = { path: ref.path, isCollection: !!ref.isCollection, cb };
  listeners.push(l);
  if (!l.isCollection) cb(snapOf(ref.path));
  // Real Firestore sends a collection listener every document as "added" the moment it attaches
  // (the app keeps no offline cache). Opt in with __fs.initialCollectionSnapshot = true.
  if (l.isCollection && globalThis.__fs.initialCollectionSnapshot) {
    const kids = [...docs.keys()].filter((p) => p.startsWith(ref.path + '/') && p.split('/').length === ref.path.split('/').length + 1);
    cb({ docChanges: () => kids.map((p) => ({ type: 'added', doc: snapOf(p) })), forEach: () => {}, metadata: { hasPendingWrites: false } });
  }
  return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); };
}
export async function setDoc(ref, data, opts) {
  if (globalThis.__fs.failNextSetDoc) { globalThis.__fs.failNextSetDoc = false; throw new Error('permission-denied'); }
  const next = opts && opts.merge ? { ...(docs.get(ref.path) || {}), ...clone(data) } : clone(data);
  globalThis.__fs.writes.push(['setDoc', ref.path]);
  docs.set(ref.path, next);
  notify(ref.path, true, 'modified');
}
// deleteField(): a marker that clone() must keep, so it is a plain object with a unique tag.
const DELETE = '__fakeDeleteField__';
export const deleteField = () => ({ [DELETE]: true });
const isDelete = (v) => !!v && typeof v === 'object' && v[DELETE] === true;
// Like Firestore's update(): each key is a dotted field path; the value replaces that field only.
function applyUpdate(data, patch) {
  const out = clone(data);
  for (const [path, value] of Object.entries(patch)) {
    const parts = path.split('.');
    let o = out;
    for (const p of parts.slice(0, -1)) { if (!o[p] || typeof o[p] !== 'object') o[p] = {}; o = o[p]; }
    const last = parts[parts.length - 1];
    if (isDelete(value)) delete o[last]; else o[last] = clone(value);
  }
  return out;
}
export function writeBatch() {
  const ops = [];
  return {
    set: (ref, data) => ops.push(['set', ref.path, clone(data)]),
    update: (ref, data) => ops.push(['update', ref.path, clone(data)]),
    delete: (ref) => ops.push(['delete', ref.path]),
    async commit() {
      if (globalThis.__fs.failNextCommit) { globalThis.__fs.failNextCommit = false; throw new Error('offline'); }
      // All or nothing, like Firestore: an update of a missing document fails the whole batch.
      for (const [op, path] of ops) if (op === 'update' && !docs.has(path)) throw new Error(`not-found: ${path}`);
      for (const [op, path, data] of ops) {
        globalThis.__fs.writes.push([op, path]);
        if (op === 'update') globalThis.__fs.patches.push([path, data]);
        if (op === 'set') docs.set(path, data);
        else if (op === 'update') docs.set(path, applyUpdate(docs.get(path), data));
        else docs.delete(path);
        notify(path, true, op === 'delete' ? 'removed' : 'modified');
      }
    },
  };
}
