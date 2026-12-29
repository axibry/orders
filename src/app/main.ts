import * as orders from './api.ts';

declare global {
  interface Window {
    orders: typeof orders;
  }
}
window.orders = orders;
