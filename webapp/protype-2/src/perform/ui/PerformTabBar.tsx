// EXEC-1 (US-EXEC-1-09) — bottom tab bar: Today, Notices, Profile. The Notices tab was held back until the
// feature existed (a tab that is always empty teaches people to ignore it); COMM-1 story 06 is that feature.
// Fixed at the very bottom, ABOVE each screen's own primary action bar (which sits at `bottom-14`, not
// `bottom-0`, once this exists) — see each screen's own comment at its action bar.
import {Bell, Calendar, User} from 'lucide-react';
import {badgeLabel} from '../../communication/noticesModel';

export type PerformTab = 'today' | 'notices' | 'profile';

export default function PerformTabBar({
  active,
  onChange,
  noticeCount = 0,
}: {
  active: PerformTab;
  onChange: (tab: PerformTab) => void;
  /** Open notices for this person; the tab shows a badge when it is above zero. */
  noticeCount?: number;
}) {
  const items: {tab: PerformTab; label: string; icon: typeof Calendar}[] = [
    {tab: 'today', label: 'Today', icon: Calendar},
    {tab: 'notices', label: 'Notices', icon: Bell},
    {tab: 'profile', label: 'Profile', icon: User},
  ];
  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed bottom-0 inset-x-0 z-20 flex h-14 border-t border-zinc-200 bg-white"
    >
      {items.map(({tab, label, icon: Icon}) => (
        <button
          key={tab}
          type="button"
          onClick={() => onChange(tab)}
          aria-label={tab === 'notices' && noticeCount > 0 ? `${label} tab, ${noticeCount} open` : `${label} tab`}
          aria-current={active === tab}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
            active === tab ? 'text-zinc-900' : 'text-zinc-400'
          }`}
        >
          <span className="relative">
            <Icon className="h-5 w-5" aria-hidden="true" />
            {tab === 'notices' && noticeCount > 0 && (
              <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 text-white">
                {badgeLabel(noticeCount)}
              </span>
            )}
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}
