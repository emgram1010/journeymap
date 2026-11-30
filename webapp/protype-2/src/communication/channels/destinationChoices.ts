// TEAM-1 story 02 - the pick-lists of places a team can be reached, per connected outside pipe. Kept in the
// communication folder so a pipe's own name (and how its places are listed) lives with the pipes and never in the
// Teams screen: the Teams screen asks for "choices for this kind" and gets a plain list, or none (then it shows a
// free text box for an id). A later pipe adds its own branch here.
import {getCommPeople, getSlackDirectory, type CommPerson} from '../communicationApi';

export interface DestinationChoice {
  value: string;
  label: string;
}

export interface DestinationChoices {
  kinds: string[];
  people: CommPerson[];
  choices: Record<string, DestinationChoice[]>;
}

export async function loadDestinationChoices(): Promise<DestinationChoices> {
  const people = await getCommPeople();
  const choices: Record<string, DestinationChoice[]> = {};
  if (people.connected_outside_kinds.includes('slack')) {
    // A failure to list places never blanks the Teams page: the admin can still type an id.
    const directory = await getSlackDirectory().catch(() => null);
    if (directory?.ok) {
      choices.slack = directory.channels.map((c) => ({value: c.id, label: `#${c.name}${c.is_member ? '' : ' (invite the app first)'}`}));
    }
  }
  return {kinds: people.connected_outside_kinds, people: people.people, choices};
}
