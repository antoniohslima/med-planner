'use client';

import { useEffect } from 'react';

import { apiGet } from '@/lib/api-client';

interface ReminderPreferences {
  preferences: {
    reminderEnabled?: boolean;
    reminderTime?: string | null;
  } | null;
}

export function ReminderScheduler() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    async function schedule() {
      try {
        const me = await apiGet<ReminderPreferences>('/api/v1/me');
        if (cancelled) return;
        const preferences = me.preferences;
        if (!preferences?.reminderEnabled || !preferences.reminderTime) return;
        if (!('Notification' in window) || Notification.permission !== 'granted') return;

        const [hours, minutes] = preferences.reminderTime.split(':').map(Number);
        const now = new Date();
        const target = new Date(now);
        target.setHours(hours, minutes, 0, 0);
        if (target.getTime() <= now.getTime()) {
          target.setDate(target.getDate() + 1);
        }
        const delay = target.getTime() - now.getTime();
        timer = setTimeout(() => {
          const todayKey = `pulso-reminder-${target.toISOString().slice(0, 10)}`;
          if (window.localStorage.getItem(todayKey)) return;
          window.localStorage.setItem(todayKey, 'sent');
          new Notification('Pulso', {
            body: 'Hora de estudar: seu plano do dia está te esperando.',
          });
        }, delay);
      } catch {
        return;
      }
    }

    void schedule();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return null;
}
