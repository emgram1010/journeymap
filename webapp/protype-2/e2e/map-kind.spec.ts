/**
 * map-kind.spec.ts — MAPKIND-1 (US-MAPKIND-1-05)
 *
 * The screen side of a map's kind: the Action / Knowledge choice in Settings, the Knowledge pill,
 * the choice locked after publish, and a refused change putting the choice back with a plain message.
 *
 * The kind endpoints (GET and PATCH journey_map/{id}/kind) are stood in for with page.route, so this
 * spec tests the SCREEN only and passes before or after those endpoints are live. The server's own
 * answers are proven separately (epic Test Results). Fixture: the shared editor fixture map (helpers.ts).
 */
import {test, expect, type Page} from '@playwright/test';
import {E2E_MAP_ID, gotoMap} from './helpers';

const KIND_URL = `**/journey_map/${E2E_MAP_ID}/kind`;

async function stubKind(page: Page, answer: {kind: 'action' | 'knowledge'; locked: boolean}, patch?: {status: number; body: unknown}) {
  await page.route(KIND_URL, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({journey_map_id: Number(E2E_MAP_ID), ...answer})});
    } else if (method === 'PATCH' && patch) {
      await route.fulfill({status: patch.status, contentType: 'application/json', body: JSON.stringify(patch.body)});
    } else {
      await route.continue();
    }
  });
}

async function openSettings(page: Page) {
  await page.getByRole('button', {name: 'Settings', exact: true}).first().click();
  await expect(page.getByTestId('map-kind-choice')).toBeVisible();
}

test('E2E-MAPKIND-1-05-01: an action map shows the choice with Action selected and no Knowledge pill', async ({page}) => {
  await stubKind(page, {kind: 'action', locked: false});
  await gotoMap(page);
  await expect(page.getByTestId('map-kind-pill')).toHaveCount(0);
  await openSettings(page);
  const choice = page.getByTestId('map-kind-choice');
  await expect(choice.getByRole('radio', {name: /Action/})).toBeChecked();
  await expect(choice.getByText('Steps someone does. Can go in a plan.')).toBeVisible();
  await expect(choice.getByText(/sign-off for the AI/)).toBeVisible();
});

test('E2E-MAPKIND-1-05-02: a knowledge map shows the pill and the choice on Knowledge', async ({page}) => {
  await stubKind(page, {kind: 'knowledge', locked: false});
  await gotoMap(page);
  await expect(page.getByTestId('map-kind-pill')).toHaveText('Knowledge');
  await openSettings(page);
  await expect(page.getByTestId('map-kind-choice').getByRole('radio', {name: /Knowledge/})).toBeChecked();
});

test('E2E-MAPKIND-1-05-03: a published map locks the choice and says how to change it', async ({page}) => {
  await stubKind(page, {kind: 'action', locked: true});
  await gotoMap(page);
  await openSettings(page);
  const choice = page.getByTestId('map-kind-choice');
  await expect(choice.getByRole('radio', {name: /Knowledge/})).toBeDisabled();
  await expect(choice.getByRole('radio', {name: /Action/})).toBeDisabled();
  await expect(choice.getByText(/Clone this map to change its kind/)).toBeVisible();
});

test('E2E-MAPKIND-1-05-04: a refused change puts the choice back and shows the reason', async ({page}) => {
  await stubKind(
    page,
    {kind: 'action', locked: false},
    {status: 400, body: {code: 'ERROR_CODE_INPUT_ERROR', message: 'This map has been published, so its kind is fixed. Clone it to make a map of the other kind. (E-MAPKIND-001)'}},
  );
  await gotoMap(page);
  await openSettings(page);
  const choice = page.getByTestId('map-kind-choice');
  await choice.getByRole('radio', {name: /Knowledge/}).check({force: true});
  await expect(choice.getByText(/E-MAPKIND-001|published, so its kind is fixed/)).toBeVisible();
  await expect(choice.getByRole('radio', {name: /Action/})).toBeChecked();
  await expect(page.getByTestId('map-kind-pill')).toHaveCount(0);
});

test('E2E-MAPKIND-1-05-05: a failed read never blocks the map: it behaves as an action map', async ({page}) => {
  await page.route(KIND_URL, (route) => route.fulfill({status: 500, contentType: 'application/json', body: '{"message":"boom"}'}));
  await gotoMap(page);
  await expect(page.getByTestId('map-kind-pill')).toHaveCount(0);
  await openSettings(page);
  await expect(page.getByTestId('map-kind-choice').getByRole('radio', {name: /Action/})).toBeChecked();
});
