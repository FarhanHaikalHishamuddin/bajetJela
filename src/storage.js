const STORAGE_KEY = 'bajetjela_state_v1';

export const DEFAULT_COMMITMENTS = [
  { id: 'parking', name: 'Sewa Parking', amount: 120, paid: false },
];

export const DEFAULT_BUCKETS = [
  { id: 'transport', name: 'Minyak & Tol', budget: 220, icon: 'fuel' },
  { id: 'vape', name: 'Flavour Vape', budget: 70, icon: 'cloud' },
  { id: 'haircut', name: 'Gunting Rambut', budget: 40, icon: 'scissors' },
];

export const WALLET_CATEGORIES = [
  { id: 'food', label: 'Food', target: 'wallet', icon: 'utensils' },
  { id: 'lifestyle', label: 'Lifestyle', target: 'wallet', icon: 'coffee' },
  { id: 'others', label: 'Others', target: 'wallet', icon: 'tag' },
];

export function createEmptyState() {
  return {
    version: 2,
    onboarded: false,
    cycle: null,
    commitments: DEFAULT_COMMITMENTS.map((c) => ({ ...c })),
    buckets: DEFAULT_BUCKETS.map((b) => ({ ...b })),
    locks: {
      asbAmount: 750,
      asbTransferred: false,
      emergencyAmount: 112,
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
