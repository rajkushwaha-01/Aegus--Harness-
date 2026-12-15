import { healthRoute } from './routes/health.js';

export function startServer(): { status: string } {
  return healthRoute();
}
