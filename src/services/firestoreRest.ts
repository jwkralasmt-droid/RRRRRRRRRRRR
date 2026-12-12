import firebaseConfig from '../../firebase-applet-config.json';
import { FIRESTORE_DATABASE_ID, auth } from './firebase';

const BASE_URL = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents`;

type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export function toFirestoreValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((v) => v !== undefined).map(toFirestoreValue),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreValue(val: FirestoreRestValue): unknown {
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('timestampValue' in val) {
    const iso = val.timestampValue;
    return {
      toDate: () => new Date(iso),
      toMillis: () => Date.parse(iso),
    };
  }
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map(fromFirestoreValue);
  }
  if ('mapValue' in val) {
    return decodeFirestoreFields(val.mapValue.fields);
  }
  return null;
}

export function decodeFirestoreFields(
  fields?: Record<string, FirestoreRestValue>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!fields) return result;
  for (const [k, v] of Object.entries(fields)) {
    result[k] = fromFirestoreValue(v);
  }
  return result;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function makePermissionError(message: string) {
  const err = new Error(message) as Error & { code?: string };
  err.code = 'permission-denied';
  return err;
}

function buildSafeDocPath(docPath: string): string {
  const segments = docPath.split('/').filter(Boolean);
  if (segments.length < 2 || segments.length % 2 !== 0) {
    throw new Error('Invalid Firestore document path');
  }
  const safeSegments = segments.map((seg) => {
    if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(seg)) {
      throw new Error('Invalid Firestore document path segment');
    }
    return encodeURIComponent(seg);
  });
  return safeSegments.join('/');
}

function assertOwnedUid(uid: string): string {
  if (typeof uid !== 'string' || !/^[a-zA-Z0-9_\-]{1,128}$/.test(uid)) {
    throw new Error('Invalid user identifier');
  }
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw makePermissionError('Unauthorized query for another user.');
  }
  return uid;
}

function assertSafeFieldMask(fields: string[]): string[] {
  return fields.map((field) => {
    if (typeof field !== 'string' || !/^[a-zA-Z0-9_]{1,64}$/.test(field)) {
      throw new Error('Invalid Firestore update mask field');
    }
    return field;
  });
}

async function parseJsonResponse<R>(res: Response): Promise<R | null> {
  const raw = await res.text();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as R;
  } catch {
    return null;
  }
}

export async function restGetDocument<T>(docPath: string): Promise<T | null> {
  const safeDocPath = buildSafeDocPath(docPath);
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/${safeDocPath}?key=${firebaseConfig.apiKey}`, {
    method: 'GET',
    headers,
  });
  if (res.status === 404) return null;
  const data = await parseJsonResponse<{
    fields?: Record<string, FirestoreRestValue>;
    error?: { code?: number; message?: string; status?: string };
  }>(res);
  if (!res.ok) {
    if (res.status === 403 || data?.error?.status === 'PERMISSION_DENIED') {
      throw makePermissionError(data?.error?.message || 'Missing or insufficient permissions.');
    }
    throw new Error(data?.error?.message || `Firestore REST GET failed (${res.status})`);
  }
  if (!data) {
    throw new Error('Invalid empty JSON response from Firestore REST GET');
  }
  return decodeFirestoreFields(data.fields) as T;
}

export async function restCommitDocument(params: {
  docPath: string;
  fields: Record<string, unknown>;
  serverTimestampFields: string[];
  updateMaskFields?: string[];
}): Promise<void> {
  const safeDocPath = buildSafeDocPath(params.docPath);
  const headers = await getAuthHeaders();
  const docName = `projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents/${safeDocPath}`;

  const encodedFields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(params.fields)) {
    if (v !== undefined) {
      encodedFields[k] = toFirestoreValue(v);
    }
  }

  const writeOp: Record<string, unknown> = {
    update: {
      name: docName,
      fields: encodedFields,
    },
    updateTransforms: assertSafeFieldMask(params.serverTimestampFields).map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    })),
  };

  if (params.updateMaskFields && params.updateMaskFields.length > 0) {
    writeOp.updateMask = {
      fieldPaths: assertSafeFieldMask(params.updateMaskFields),
    };
  }

  const res = await fetch(`${BASE_URL}:commit?key=${firebaseConfig.apiKey}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ writes: [writeOp] }),
  });

  const data = await parseJsonResponse<{
    error?: { code?: number; message?: string; status?: string };
  }>(res);
  if (!res.ok) {
    if (res.status === 403 || data?.error?.status === 'PERMISSION_DENIED') {
      throw makePermissionError(data?.error?.message || 'Missing or insufficient permissions.');
    }
    throw new Error(data?.error?.message || `Firestore REST commit failed (${res.status})`);
  }
}

export async function restQueryOrdersByUser<T>(uid: string): Promise<T[]> {
  const safeUid = assertOwnedUid(uid);
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}:runQuery?key=${firebaseConfig.apiKey}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'orders' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'userId' },
            op: 'EQUAL',
            value: { stringValue: safeUid },
          },
        },
      },
    }),
  });

  const payload = await parseJsonResponse<
    | Array<{
        document?: { name: string; fields?: Record<string, FirestoreRestValue> };
        error?: { code?: number; message?: string; status?: string };
      }>
    | { error?: { code?: number; message?: string; status?: string } }
  >(res);

  if (!res.ok) {
    const errObj = Array.isArray(payload) ? payload[0]?.error : payload?.error;
    if (res.status === 403 || errObj?.status === 'PERMISSION_DENIED') {
      throw makePermissionError(errObj?.message || 'Missing or insufficient permissions.');
    }
    throw new Error(errObj?.message || `Firestore REST query failed (${res.status})`);
  }

  const rows = Array.isArray(payload) ? payload : [];
  const results: T[] = [];
  for (const row of rows) {
    if (row.document?.fields) {
      const id = row.document.name.split('/').pop();
      results.push({
        id,
        ...decodeFirestoreFields(row.document.fields),
      } as T);
    }
  }
  return results;
}

export async function restQueryAllOrders<T>(limitCount = 50): Promise<T[]> {
  if (!auth.currentUser) {
    throw makePermissionError('Authentication required to list orders.');
  }
  const safeLimit = Math.min(100, Math.max(1, Math.trunc(limitCount)));
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}:runQuery?key=${firebaseConfig.apiKey}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'orders' }],
        orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
        limit: safeLimit,
      },
    }),
  });

  const payload = await parseJsonResponse<
    | Array<{
        document?: { name: string; fields?: Record<string, FirestoreRestValue> };
        error?: { code?: number; message?: string; status?: string };
      }>
    | { error?: { code?: number; message?: string; status?: string } }
  >(res);

  if (!res.ok) {
    const errObj = Array.isArray(payload) ? payload[0]?.error : payload?.error;
    if (res.status === 403 || errObj?.status === 'PERMISSION_DENIED') {
      throw makePermissionError(errObj?.message || 'Missing or insufficient permissions.');
    }
    throw new Error(errObj?.message || `Firestore REST query failed (${res.status})`);
  }

  const rows = Array.isArray(payload) ? payload : [];
  const results: T[] = [];
  for (const row of rows) {
    if (row.document?.fields) {
      const id = row.document.name.split('/').pop();
      results.push({
        id,
        ...decodeFirestoreFields(row.document.fields),
      } as T);
    }
  }
  return results;
}
