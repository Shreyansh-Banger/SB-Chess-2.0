import type { TimeControlConfig } from './types';

export const TIME_CONTROL_PRESETS: TimeControlConfig[] = [
  {
    id: 'unlimited',
    label: 'No Clock (Unlimited)',
    category: 'unlimited',
    baseSeconds: 0,
    incrementSeconds: 0,
    delayType: 'none',
    delaySeconds: 0,
    unlimited: true,
  },
  {
    id: '1+0',
    label: '1+0 Bullet',
    category: 'bullet',
    baseSeconds: 60,
    incrementSeconds: 0,
    delayType: 'none',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '1+1',
    label: '1+1 Bullet',
    category: 'bullet',
    baseSeconds: 60,
    incrementSeconds: 1,
    delayType: 'fischer',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '2+1',
    label: '2+1 Bullet',
    category: 'bullet',
    baseSeconds: 120,
    incrementSeconds: 1,
    delayType: 'fischer',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '3+0',
    label: '3+0 Blitz',
    category: 'blitz',
    baseSeconds: 180,
    incrementSeconds: 0,
    delayType: 'none',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '3+2',
    label: '3+2 Blitz',
    category: 'blitz',
    baseSeconds: 180,
    incrementSeconds: 2,
    delayType: 'fischer',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '5+0',
    label: '5+0 Blitz',
    category: 'blitz',
    baseSeconds: 300,
    incrementSeconds: 0,
    delayType: 'none',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '5+3',
    label: '5+3 Blitz',
    category: 'blitz',
    baseSeconds: 300,
    incrementSeconds: 3,
    delayType: 'fischer',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '10+0',
    label: '10+0 Rapid',
    category: 'rapid',
    baseSeconds: 600,
    incrementSeconds: 0,
    delayType: 'none',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '10+5',
    label: '10+5 Rapid',
    category: 'rapid',
    baseSeconds: 600,
    incrementSeconds: 5,
    delayType: 'fischer',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '15+10',
    label: '15+10 Rapid',
    category: 'rapid',
    baseSeconds: 900,
    incrementSeconds: 10,
    delayType: 'fischer',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '30+0',
    label: '30+0 Classical',
    category: 'classical',
    baseSeconds: 1800,
    incrementSeconds: 0,
    delayType: 'none',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '30+20',
    label: '30+20 Classical',
    category: 'classical',
    baseSeconds: 1800,
    incrementSeconds: 20,
    delayType: 'fischer',
    delaySeconds: 0,
    unlimited: false,
  },
  {
    id: '60+0',
    label: '60+0 Classical',
    category: 'classical',
    baseSeconds: 3600,
    incrementSeconds: 0,
    delayType: 'none',
    delaySeconds: 0,
    unlimited: false,
  },
];

export function formatClockMs(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms));
  const totalSec = Math.floor(safe / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  if (totalSec < 20) {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
