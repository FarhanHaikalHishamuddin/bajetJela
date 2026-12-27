const STORAGE_KEY = 'bajetjela_state_v1';

export const DEFAULT_COMMITMENTS = [
  { id: 'rent', name: 'Room / Rent', amount: 500, paid: false },
  { id: 'motor', name: 'Car / Motor', amount: 250, paid: false },
  { id: 'parents', name: 'Parents', amount: 200, paid: false },
  { id: 'telco', name: 'Phone & WiFi', amount: 60, paid: false },
];

export const DEFAULT_BUCKETS = [
  { id: 'transport', name: 'Transport', budget: 200, icon: 'fuel' },
  { id: 'vape', name: 'Vape', budget: 80, icon: 'cloud' },
  { id: 'haircut', name: 'Haircut', budget: 40, icon: 'scissors' },
];

export const WALLET_CATEGORIES = [
  { id: 'food', label: 'Food', target: 'wallet', icon: 'utensils' },
  { id: 'lifestyle', label: 'Lifestyle', target: 'wallet', icon: 'coffee' },
];

export function createEmptyState() {
  return {
    version: 1,
    onboarded: false,
    cycle: null,
    commitments: DEFAULT_COMMITMENTS.map((c) => ({ ...c })),
    buckets: DEFAULT_BUCKETS.map((b) => ({ ...b })),
    locks: {
      asbAmount: 500,
      asbTransferred: false,
      emergencyAmount: 200,
    },
    transactions: [],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyState();
    return {
      ...createEmptyState(),
      ...parsed,
    };
  } catch {
    return createEmptyState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function exportStateJSON(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bajetjela-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
