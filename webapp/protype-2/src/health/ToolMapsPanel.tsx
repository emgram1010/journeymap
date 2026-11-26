import React, {useEffect, useState} from 'react';
import {getOpsToolMaps} from '../xano';
import {toolMapRows, toolMapRowText, toolMapsSummary, type ToolMapsPanelData} from './toolMapsModel';

/**
 * TOOLMAP-1 story 02 - which AI write tools have an approved "how to use this tool" map, and how many
 * AI writes would have been (or were) refused in the last 7 days. Loads on its own, so a failure here
 * never blanks the rest of the Health page.
 */
export default function ToolMapsPanel() {
  const [data, setData] = useState<ToolMapsPanelData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getOpsToolMaps()
      .then((r) => live && setData(r))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const rows = data ? toolMapRows(data) : [];

  return (
    <div data-testid="health-tool-maps">
      <h2 className="text-sm font-medium text-zinc-700 mb-2">Tool maps</h2>
      {failed ? (
        <div className="text-sm text-zinc-500">Couldn't load the tool maps right now.</div>
      ) : !data ? (
        <div className="text-sm text-zinc-500">Loading…</div>
      ) : (
        <div className="space-y-2">
          <div className="text-sm text-zinc-700">{toolMapsSummary(data)}</div>
          {rows.length > 0 && (
            <ul className="space-y-1">
              {rows.map((r) => (
                <li
                  key={r.tool}
                  className={`rounded-md border px-3 py-2 text-sm ${r.approved ? 'border-zinc-200 bg-white text-zinc-700' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
                >
                  {toolMapRowText(r)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
