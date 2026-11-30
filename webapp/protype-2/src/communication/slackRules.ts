/**
 * COMM-1 story 07 - the Slack pipe's plain rules, in one place a test can check. The twin of
 * functions/communication/pipe/slack/send.xs (words and message shape) and worker_retry_sends.xs (retry times).
 * Nothing here names a customer or reads a secret: the message is built from the generic envelope only.
 */
export interface SlackEnvelope {
  title: string;
  body: string;
  expected_action?: string;
  deadline_at?: number;
}

/** Retry after 1, 5 and 15 minutes (after the 1st, 2nd and 3rd failed attempt); after the 3rd retry: gave up. */
export const RETRY_AFTER_MINUTES: Record<number, number> = {1: 1, 2: 5, 3: 15};
export const MAX_AUTOMATIC_RETRIES = 3;

export function retryAfterMinutes(failedAttempt: number): number | null {
  return RETRY_AFTER_MINUTES[failedAttempt] ?? null;
}

/** True when a failed attempt (attempt number, age in minutes) is due for its automatic retry. */
export function retryDue(failedAttempt: number, ageMinutes: number): boolean {
  const wait = retryAfterMinutes(failedAttempt);
  return wait !== null && ageMinutes >= wait;
}

export function gaveUp(failedAttempt: number): boolean {
  return failedAttempt > MAX_AUTOMATIC_RETRIES;
}

const REFUSED_KEY_ERRORS = ['invalid_auth', 'token_revoked', 'account_inactive', 'not_authed', 'token_expired'];

/** A Slack error code that means the saved key is no longer good: the pipe must be reconnected. */
export function needsReconnect(slackError: string): boolean {
  return REFUSED_KEY_ERRORS.includes(slackError);
}

/** Slack's own error code in plain words (the code itself is not a secret, so unknown ones are shown after "Slack said:"). */
export function plainSlackError(slackError: string): string {
  if (slackError === '') return '';
  if (slackError === 'not_connected') return 'Slack is not connected for this account.';
  if (slackError === 'no_target') return 'This person has no Slack address and the topic has no channel route.';
  if (needsReconnect(slackError)) return 'Slack refused the saved key. An admin needs to reconnect Slack.';
  if (slackError === 'not_in_channel' || slackError === 'channel_not_found') {
    return 'The Emgram app is not in that channel. Invite it with /invite @Emgram, then try again.';
  }
  if (slackError === 'users_not_found' || slackError === 'user_not_found' || slackError === 'cannot_dm_bot') {
    return 'Slack could not find this person. Check their Slack address.';
  }
  if (slackError === 'ratelimited') return 'Slack asked us to slow down. It will be tried again.';
  if (slackError === 'slack_unreachable') return 'Slack could not be reached.';
  return `Slack said: ${slackError}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The message text: mention (only when posting to a channel), bold title, the rendered message, what to do, the deadline. */
export function buildSlackText(envelope: SlackEnvelope, opts: {destination: string; personId: string}): string {
  const mention = opts.destination !== '' && opts.personId !== '' ? `<@${opts.personId}> ` : '';
  let deadline = '';
  if (envelope.deadline_at && envelope.deadline_at > 0) {
    const d = new Date(envelope.deadline_at);
    deadline = `\nBy: ${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
  }
  const action = envelope.expected_action ? `\nTo do: ${envelope.expected_action.replace(/_/g, ' ')}` : '';
  return `${mention}*${envelope.title}*\n${envelope.body}${action}${deadline}`;
}

/** "slack:<channel>:<message ts>:<thread ts>" - what the delivery row stores so a thread can be found and replies matched (story 12). */
export function slackMessageId(channel: string, ts: string, threadTs: string): string {
  return `slack:${channel}:${ts}:${threadTs !== '' ? threadTs : ts}`;
}

/** The thread root of an earlier message id in the same channel, or '' when it is in another channel. */
export function threadRootFrom(messageId: string, channel: string): string {
  const prefix = `slack:${channel}:`;
  if (!messageId.startsWith(prefix)) return '';
  const parts = messageId.slice(prefix.length).split(':');
  return parts[parts.length - 1];
}

/** True when a Slack key looks like a bot token (the real check is Slack's own auth.test). */
export function looksLikeBotToken(key: string): boolean {
  const k = key.trim();
  return k.startsWith('xoxb-') && k.length > 20;
}
