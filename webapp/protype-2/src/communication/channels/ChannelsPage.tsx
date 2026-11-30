// COMM-1 story 06 - Settings -> Channels: the on/off switch and policies, topics, pipes, people and topic routes
// in one page. Admin only (the route guard is a convenience; every endpoint behind it refuses a non-admin).
// Every section loads from the server on mount, so a full reload shows exactly what is stored (T-COMM-06-4).
import {useCallback, useEffect, useState} from 'react';
import {Loader2, Radio} from 'lucide-react';
import {friendlyError} from '../../xano';
import {
  getCommChannels,
  getCommPeople,
  getCommRoutes,
  getCommSettings,
  getCommTopics,
  getSlackDirectory,
  type SlackDirectory,
  type CommChannel,
  type CommPerson,
  type CommRoute,
  type CommTopic,
} from '../communicationApi';
import type {Policy} from '../policyRules';
import PeopleSection from './PeopleSection';
import PipesSection from './PipesSection';
import SlackSection from './SlackSection';
import PoliciesSection from './PoliciesSection';
import RoutesSection from './RoutesSection';
import {Problem} from './Section';
import TopicsSection from './TopicsSection';

interface Loaded {
  policy: Policy;
  channels: CommChannel[];
  people: CommPerson[];
  outsideKinds: string[];
  topics: CommTopic[];
  routes: CommRoute[];
  directory: SlackDirectory | null;
}

export default function ChannelsPage() {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [settings, channels, people, topics, routes] = await Promise.all([
        getCommSettings(),
        getCommChannels(),
        getCommPeople(),
        getCommTopics(true),
        getCommRoutes(),
      ]);
      // The pick-lists come from the connected Slack; a failure there never blanks the page.
      const slackOn = channels.channels.some((c) => c.kind === 'slack' && c.connected);
      const directory = slackOn ? await getSlackDirectory().catch(() => null) : null;
      setData({
        directory,
        policy: settings.policy,
        channels: channels.channels,
        people: people.people,
        outsideKinds: people.connected_outside_kinds,
        topics: topics.topics,
        routes: routes.routes,
      });
      setError(null);
    } catch (e) {
      setError(friendlyError(e, "We couldn't load the Channels page. Please reload; if it keeps failing, tell your admin."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4">
      <h1 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
        <Radio className="h-4 w-4" aria-hidden="true" /> Channels
      </h1>
      <p className="text-sm text-zinc-600">
        Who is told, how fast, and how it reaches them. Maps never name a channel: they say who needs to know, and this page decides how.
      </p>
      <Problem message={error} />
      {!data && !error && (
        <div className="flex items-center gap-2 p-6 text-sm text-zinc-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading…
        </div>
      )}
      {data && (
        <>
          <PoliciesSection policy={data.policy} people={data.people} onSaved={(policy) => setData((d) => (d ? {...d, policy} : d))} />
          <TopicsSection topics={data.topics} onChanged={() => void load()} />
          <PipesSection channels={data.channels} />
          <SlackSection channel={data.channels.find((c) => c.kind === 'slack')} onChanged={() => void load()} />
          <PeopleSection people={data.people} outsideKinds={data.outsideKinds} directory={data.directory} onChanged={() => void load()} />
          <RoutesSection routes={data.routes} topics={data.topics} outsideKinds={data.outsideKinds} directory={data.directory} onChanged={() => void load()} />
        </>
      )}
    </div>
  );
}
