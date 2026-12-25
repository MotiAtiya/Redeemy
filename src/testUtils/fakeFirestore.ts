/* eslint-disable @typescript-eslint/no-explicit-any */
// A tiny in-memory stand-in for firebase/firestore, for app-logic tests. The real
// rules are tested in firebase/tests; here only family reads are guarded, because
// the app has to handle being refused.
//
//   jest.mock('firebase/firestore', () => require('@/testUtils/fakeFirestore').firestoreMock);

type Data = Record<string, any>;
type Listener = { target: any; next: (snap: any) => void; error: (err: any) => void; live: boolean };

const DELETE = Symbol('deleteField');

class Timestamp {
  constructor(private readonly ms: number) {}
  static now() { return new Timestamp(Date.now()); }
  static fromMillis(ms: number) { return new Timestamp(ms); }
  static fromDate(date: Date) { return new Timestamp(date.getTime()); }
  toDate() { return new Date(this.ms); }
}

export const fake = {
  data: {} as Data,
  listeners: [] as Listener[],
  /** Writes and other calls, in order, e.g. "set users/u" */
  log: [] as string[],
  currentUid: null as string | null,
  /** Return an error to make a write fail, or a promise to delay it */
  onWrite: undefined as undefined | ((op: string) => unknown),
  reset() {
    Object.assign(fake, { data: {}, listeners: [], log: [], currentUid: null, onWrite: undefined });
  },
  listenersFor(path: string) {
    return fake.listeners.filter((l) => l.live && (l.target.path ?? l.target.collection) === path);
  },
  /** Delivers the current state to the live listeners of a document or collection */
  emit(path: string, { fromCache = false } = {}) {
    fake.listenersFor(path).forEach((l) => {
      const snap = l.target.path ? docSnap(path) : runQuery(l.target);
      l.next({ ...snap, metadata: { fromCache } });
    });
  },
};

export const firestoreError = (code: string) => Object.assign(new Error(code), { code });

function docSnap(path: string) {
  return { id: path.split('/')[1], ref: { path }, exists: () => path in fake.data, data: () => fake.data[path] };
}

function runQuery(q: any) {
  const docs = Object.keys(fake.data)
    .filter((path) => path.startsWith(`${q.collection}/`))
    .filter((path) => q.filters.every(({ field, op, value }: any) => {
      const actual = field.split('.').reduce((o: any, key: string) => o?.[key], fake.data[path]);
      return op === '==' ? actual === value : actual != null;
    }))
    .map(docSnap);
  return { docs, empty: docs.length === 0, size: docs.length };
}

function checkFamilyRead(path: string) {
  const family = path.startsWith('families/') && fake.data[path];
  if (family && !(fake.currentUid! in family.members)) throw firestoreError('permission-denied');
}

function applyChanges(target: Data, changes: Data) {
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) throw firestoreError('invalid-argument'); // like the real SDK
    const keys = key.split('.');
    const last = keys.pop()!;
    const parent = keys.reduce((o, k) => (o[k] = { ...o[k] }), target);
    if (value === DELETE) delete parent[last];
    else parent[last] = value;
  }
}

async function write(op: 'set' | 'update' | 'delete', path: string, changes: Data = {}, merge = true) {
  const entry = `${op} ${path}`;
  const result = await fake.onWrite?.(entry);
  if (result instanceof Error) throw result;
  if (op === 'update' && !(path in fake.data)) throw firestoreError('not-found');
  fake.log.push(entry);
  if (op === 'delete') {
    delete fake.data[path];
    return;
  }
  const next = { ...(merge ? fake.data[path] : {}) };
  applyChanges(next, changes);
  fake.data[path] = next;
}

/** Applies its writes one after the other: good enough when none of them fails */
function queuedWrites() {
  const writes: (() => Promise<void>)[] = [];
  return {
    set: (ref: any, data: Data, options?: any) => { writes.push(() => write('set', ref.path, data, !!options?.merge)); },
    update: (ref: any, data: Data) => { writes.push(() => write('update', ref.path, data)); },
    delete: (ref: any) => { writes.push(() => write('delete', ref.path)); },
    commit: async () => { for (const run of writes) await run(); },
  };
}

const getDoc = async (ref: any) => { checkFamilyRead(ref.path); return docSnap(ref.path); };

let nextId = 0;
export const firestoreMock = {
  __esModule: true,
  Timestamp,
  collection: (_db: unknown, name: string) => ({ collection: name, filters: [] }),
  doc: (first: any, ...path: string[]) => ({
    ...(path.length ? { path: path.join('/'), id: path[path.length - 1] }
      : { id: `new${++nextId}`, path: `${first.collection}/new${nextId}` }),
  }),
  where: (field: string, op: string, value: unknown) => ({ field, op, value }),
  limit: () => null,
  query: (q: any, ...filters: any[]) => ({ ...q, filters: [...q.filters, ...filters.filter(Boolean)] }),
  serverTimestamp: () => Timestamp.fromMillis(0),
  deleteField: () => DELETE,
  getDoc,
  getDocFromServer: getDoc,
  // Nothing is kept on the device unless a test says so
  getDocFromCache: async (ref: any) => { throw new Error(`${ref.path} is not cached`); },
  getDocs: async (q: any) => runQuery(q),
  setDoc: (ref: any, data: Data, options?: any) => write('set', ref.path, data, !!options?.merge),
  updateDoc: (ref: any, data: Data) => write('update', ref.path, data),
  deleteDoc: (ref: any) => write('delete', ref.path),
  addDoc: async (c: any, data: Data) => {
    const path = `${c.collection}/new${++nextId}`;
    await write('set', path, data);
    return { id: path.split('/')[1], path };
  },
  writeBatch: queuedWrites,
  runTransaction: async (_db: unknown, run: (tx: any) => Promise<unknown>) => {
    const { commit, ...writes } = queuedWrites();
    const result = await run({ get: getDoc, ...writes });
    await commit();
    return result;
  },
  onSnapshot: (target: any, ...args: any[]) => {
    const [next, error] = args.filter((a) => typeof a === 'function');
    const listener: Listener = { target, next, error, live: true };
    fake.listeners.push(listener);
    return () => { listener.live = false; };
  },
};
