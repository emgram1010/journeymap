// COMM-1 story 06 - "Notices" in the main app: my notices, with a badge in the menu. Tapping one opens the step
// on the Execution screen (/perform?job=<id>). Opening checks the person can see that job there: a job that
// is not on their list shows a plain message instead of failing.
import {useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Bell} from 'lucide-react';
import NoticesList from './NoticesList';
import {useNotices} from './useNotices';
import {acknowledgeNotice} from './communicationApi';
import {friendlyError} from '../xano';

export default function NoticesPage() {
  const navigate = useNavigate();
  const [showClosed, setShowClosed] = useState(false);
  const {items, loading, error, reload} = useNotices(showClosed);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const gotIt = async (id: number) => {
    setBusyId(id);
    setProblem(null);
    try {
      await acknowledgeNotice(id);
      reload();
    } catch (e) {
      setProblem(friendlyError(e, "We couldn't save that just now. Please try again."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
        <h1 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
          <Bell className="h-4 w-4" aria-hidden="true" /> Notices
        </h1>
        <label className="flex items-center gap-2 text-xs text-zinc-600">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
          Show what closed this week
        </label>
      </div>
      <NoticesList
        items={items}
        loading={loading}
        error={error}
        banner={problem}
        busyId={busyId}
        onOpen={(n) => navigate(n.link)}
        onAcknowledge={(n) => void gotIt(n.id)}
      />
    </div>
  );
}
