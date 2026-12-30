import type { Answers } from '../hooks/library'

/** What `quarry --json` prints, cut down to a few folders and collections. */
export function answers(holds: Record<string, number>, isOn = true): Answers {
  return {
    status: JSON.stringify({
      document_count: 6230,
      enablement: isOn
        ? 'Quarry on: project enabled (/home/me/.punt-labs/quarry/enabled)'
        : 'Quarry off: no enabled marker (/home/me/.punt-labs/quarry/enabled)',
    }),
    registrations: JSON.stringify([
      { collection: 'home', directory: '/home/me', watch_state: 'watched' },
      { collection: 'app', directory: '/home/me/app', watch_state: 'scan-only' },
    ]),
    collections: JSON.stringify(
      Object.entries(holds).map(([collection, count]) => ({ collection, document_count: count })),
    ),
  }
}
