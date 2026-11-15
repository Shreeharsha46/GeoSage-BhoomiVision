import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Mock localStorage
const localStorageMock = {
  store: {},
  clear() { this.store = {}; },
  getItem(key) { return this.store[key] ?? null; },
  setItem(key, value) { this.store[key] = String(value); },
  removeItem(key) { delete this.store[key]; },
  get length() { return Object.keys(this.store).length; },
  key(i) { return Object.keys(this.store)[i] ?? null; },
};

global.localStorage = localStorageMock;

// Mock IndexedDB for unit tests (very small in‑memory stub)
global.indexedDB = {
  open: vi.fn(() => ({
    onsuccess: null,
    onerror: null,
    result: {
      objectStoreNames: { contains: () => true },
      transaction: () => ({
        objectStore: () => ({
          put: vi.fn(),
          get: vi.fn(() => ({ onsuccess: null, result: 'mock-base64' })),
          delete: vi.fn(),
        }),
        oncomplete: null,
      }),
    },
  })),
};