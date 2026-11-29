import '@testing-library/jest-dom/vitest'
// Recharts ResponsiveContainer needs ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver = class ResizeObserver {
  constructor(cb) { this.cb = cb }
  observe() { this.cb([{ contentRect: { width: 600, height: 300 } }]) }
  unobserve() {}
  disconnect() {}
}
