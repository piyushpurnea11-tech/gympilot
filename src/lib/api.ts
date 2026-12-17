import { jsPDF } from 'jspdf';
import { auth } from './firebase.ts';

const SESSION_TOKEN_KEY = 'pr_creations_bearer_token';
let inMemoryToken: string | null = null;

function readStoredToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const saved = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
      if (saved) {
        inMemoryToken = saved;
        return saved;
      }
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return null;
}

export function setInMemoryToken(token: string | null) {
  inMemoryToken = token;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (token) {
        window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      } else {
        window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

export function getInMemoryToken(): string | null {
  return readStoredToken();
}

export async function apiFetch<T = unknown>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const activeToken = readStoredToken();
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  } else {
    try {
      await auth.authStateReady();
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.set('Authorization', `Bearer ${idToken}`);
      }
    } catch {
      // Fall back to HttpOnly session cookie if Firebase user is not signed in
    }
  }

  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    if (res.status === 401 && url !== '/api/auth/login' && url !== '/api/auth/bootstrap') {
      setInMemoryToken(null);
    }
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) || `Request failed (${res.status})`;
    throw new Error(message);
  }

  return data as T;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadPdfReport(
  filename: string,
  title: string,
  subtitle: string,
  summaryLines: string[],
  headers: string[],
  rows: Array<Array<string | number>>,
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(16);
  doc.text(title, 14, 18);
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(subtitle, 14, 25);

  let y = 34;
  doc.setTextColor(30);
  doc.setFontSize(10);
  for (const line of summaryLines) {
    doc.text(line, 14, y);
    y += 6;
  }

  y += 4;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  const colWidth = Math.floor(182 / Math.max(1, headers.length));
  headers.forEach((h, idx) => {
    doc.text(String(h).slice(0, 22), 14 + idx * colWidth, y);
  });
  y += 3;
  doc.line(14, y, 196, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  for (const row of rows.slice(0, 40)) {
    if (y > 278) {
      doc.addPage();
      y = 20;
    }
    row.forEach((cell, idx) => {
      doc.text(String(cell ?? '').slice(0, 22), 14 + idx * colWidth, y);
    });
    y += 6;
  }

  doc.save(filename);
}
