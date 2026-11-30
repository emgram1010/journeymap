// COMM-1 story 07 - Slack, the first outside pipe: connect (paste the Bot User OAuth Token once, or use the key the
// server already holds), replace the key, send a test to yourself, disconnect. The key is sent to the server and
// never shown or kept here: the field is cleared the moment it is sent, and nothing on this page can read it back.
import {useState} from 'react';
import {friendlyError} from '../../xano';
import {connectSlack, disconnectSlack, sendSlackTest, type CommChannel} from '../communicationApi';
import {looksLikeBotToken} from '../slackRules';
import {Problem, Saved, Section, buttonClass, ghostButtonClass, inputClass} from './Section';

export default function SlackSection({channel, onChanged}: {channel: CommChannel | undefined; onChanged: () => void}) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const connected = channel?.connected === true;
  const needsReconnect = channel?.needs_reconnect === true;
  const state = connected ? `Connected to ${channel?.workspace || 'Slack'}` : needsReconnect ? 'Needs reconnecting' : 'Not connected';

  const run = async (fn: () => Promise<string | null>, fallback: string) => {
    setBusy(true);
    setProblem(null);
    setNote(null);
    try {
      const done = await fn();
      if (done) setNote(done);
      onChanged();
    } catch (e) {
      setProblem(friendlyError(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  const connect = (useServerKey: boolean) => {
    if (!useServerKey && !looksLikeBotToken(key)) {
      setProblem('Paste the Bot User OAuth Token from your Slack app. It starts with xoxb-.');
      return Promise.resolve();
    }
    const sent = key;
    setKey('');
    return run(async () => {
      const r = await connectSlack({key: sent, useServerKey});
      if (r.workspace_changed) {
        return `Key replaced. This is a different Slack workspace (${r.workspace}): check each person's Slack address and each topic route below, they belong to the old one.`;
      }
      return r.replaced ? `Key replaced. Connected to ${r.workspace}.` : `Connected to ${r.workspace}.`;
    }, "We couldn't connect Slack. Check the key and try again.");
  };

  return (
    <Section title="Slack" hint="Slack is the first outside pipe. In-app notices keep working whatever happens here." testId="comm-slack">
      <p className="text-sm text-zinc-900" data-testid="comm-slack-state">{state}</p>
      {needsReconnect && (
        <p className="text-xs text-amber-800">
          Slack refused the saved key, so Slack sends are stopped. Replace the key below to start them again. Notices still arrive in the app.
        </p>
      )}
      <div className="space-y-2">
        <label className="block text-xs text-zinc-600" htmlFor="comm-slack-key">
          {connected ? 'Replace the key' : 'Bot User OAuth Token'}
        </label>
        <input
          id="comm-slack-key"
          type="password"
          autoComplete="off"
          className={inputClass}
          value={key}
          placeholder="xoxb-…"
          onChange={(e) => setKey(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} disabled={busy} onClick={() => void connect(false)} data-testid="comm-slack-connect">
            {connected ? 'Replace' : 'Connect'}
          </button>
          {!connected && (
            <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void connect(true)} data-testid="comm-slack-use-server-key">
              Use the key saved on the server
            </button>
          )}
          {connected && (
            <>
              <button
                type="button"
                className={ghostButtonClass}
                disabled={busy}
                data-testid="comm-slack-test"
                onClick={() => void run(async () => (await sendSlackTest()).message, "We couldn't send the test.")}
              >
                Send test to me
              </button>
              <button
                type="button"
                className={ghostButtonClass}
                disabled={busy}
                data-testid="comm-slack-disconnect"
                onClick={() => {
                  if (window.confirm('Disconnect Slack? The saved key is destroyed and Slack sends stop. Slack addresses are kept.')) {
                    void run(async () => {
                      await disconnectSlack();
                      return 'Disconnected. The saved key is destroyed.';
                    }, "We couldn't disconnect Slack.");
                  }
                }}
              >
                Disconnect
              </button>
            </>
          )}
        </div>
        <p className="text-xs text-zinc-500">
          The key is never shown again after you send it. Send test goes only to your own Slack address (set it under People).
        </p>
      </div>
      <Problem message={problem} />
      <Saved message={note} />
    </Section>
  );
}
