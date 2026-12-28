import type { ReactNode } from 'react';
import type { SettingsLeaveGuard } from '../settings/settings-return';
import { OVERVIEW_LAYOUT_OPTIONS, type OverviewLayout } from '../common/overview-layout';
export interface UserProfile {
  id?: number;
  username: string;
  email?: string;
  displayName: string;
  profilePicture: string | null;
  overviewLayout?: OverviewLayout;
}

interface SettingsTabProps {
  userId: number;
  financialSettings?: ReactNode;
  simulationSettings?: ReactNode;
  demo: boolean;
  profile: UserProfile;
  profileStatus: 'loading' | 'ready' | 'error';
  onRetryProfile: () => void;
  onUpdateProfile: (updated: UserProfile) => void;
  activeTheme: 'light' | 'dark';
  onSelectTheme: (theme: 'light' | 'dark' | 'system') => void;
  overviewLayout?: OverviewLayout;
  onSelectOverviewLayout?: (layout: OverviewLayout) => Promise<void> | void;
  registerLeaveGuard?: (guard: SettingsLeaveGuard | null) => void;
}

export default function SettingsTab({
  financialSettings,
  simulationSettings,
  activeTheme,
  onSelectTheme,
  overviewLayout = 'default',
  onSelectOverviewLayout,
}: SettingsTabProps) {
  return (
    <section className="space-y-6 py-6">
      <h2 className="text-2xl text-text">Demo settings</h2>
      <p className="text-sm text-muted">
        Appearance and simulation preferences stay in this browser. Use fictional values only.
      </p>
      <section className="rounded-xl border border-border p-5 space-y-3">
        <h3 className="text-lg text-text">Appearance</h3>
        <div className="flex gap-3">
          {(['light', 'dark', 'system'] as const).map((theme) => (
            <button
              key={theme}
              className="rounded-lg border border-border px-4 py-2 cursor-pointer text-text"
              aria-pressed={theme === activeTheme}
              onClick={() => onSelectTheme(theme)}
            >
              {theme}
            </button>
          ))}
        </div>
        <label className="block text-sm text-text">
          Overview layout{' '}
          <select
            className="ml-3 rounded border border-border bg-surface p-2 text-text"
            value={overviewLayout}
            onChange={(e) => void onSelectOverviewLayout?.(e.target.value as OverviewLayout)}
          >
            {OVERVIEW_LAYOUT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.title}
              </option>
            ))}
          </select>
        </label>
      </section>
      {simulationSettings}
      {financialSettings}
    </section>
  );
}
