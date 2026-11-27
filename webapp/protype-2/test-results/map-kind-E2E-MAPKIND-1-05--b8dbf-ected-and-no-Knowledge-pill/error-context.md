# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: map-kind.spec.ts >> E2E-MAPKIND-1-05-01: an action map shows the choice with Action selected and no Knowledge pill
- Location: e2e\map-kind.spec.ts:34:1

# Error details

```
TimeoutError: page.waitForSelector: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('[class*="tabulator"]') to be visible

```

# Page snapshot

```yaml
- generic [ref=e4]:
  - generic [ref=e5]:
    - generic [ref=e6]: E
    - heading "Emgram" [level=1] [ref=e7]
    - paragraph [ref=e8]: Sign in to your account
  - generic [ref=e10]:
    - generic [ref=e11]:
      - generic [ref=e12]: Email
      - textbox "you@example.com" [ref=e13]
    - generic [ref=e14]:
      - generic [ref=e15]: Password
      - generic [ref=e16]:
        - textbox "••••••••" [ref=e17]
        - button [ref=e18]:
          - img [ref=e19]
    - button "Sign in" [disabled] [ref=e22]
  - paragraph [ref=e23]:
    - text: Don't have an account?
    - link "Create one" [ref=e24] [cursor=pointer]:
      - /url: /register
```

# Test source

```ts
  1   | /**
  2   |  * Shared helper for specs that need the journey-map editor.
  3   |  *
  4   |  * WHY: before the new-ui redesign, `page.goto('/')` landed on the map
  5   |  * editor. Now `/` redirects to the Architectures list, so specs open a
  6   |  * map by id instead. The id comes from E2E_MAP_ID (default: a dedicated
  7   |  * draft map 269 "E2E editor fixture 2 (safe to delete)" in the test account, which has stages, lenses
  8   |  * and cells, created for these specs so they never write into other fixtures).
  9   |  */
  10  | import {test, type Page} from '@playwright/test';
  11  | 
  12  | export const E2E_MAP_ID = process.env.E2E_MAP_ID ?? '269';
  13  | 
  14  | /**
  15  |  * ITEM-1 specs get their OWN map (it ends up with an Items row, which would change
  16  |  * "the last row" for every other editor spec). Map 266 "E2E editor fixture".
  17  |  */
  18  | export const E2E_ITEMS_MAP_ID = process.env.E2E_ITEMS_MAP_ID ?? '266';
  19  | 
  20  | /**
  21  |  * Open the journey-map editor for the fixture map and wait for the matrix.
  22  |  *
  23  |  * It also closes the Journey Health side panel. That panel opens by
  24  |  * default as a fixed 256px column on the right edge and, at 1280px wide,
  25  |  * sits on top of the AI chat panel (its New Session and Send buttons).
  26  |  * Specs here test the chat, not the panel, so a user would close it
  27  |  * first. (App issue noted in EPIC-COP-8 US-COP-8-06 results.)
  28  |  */
  29  | export async function gotoMap(page: Page, mapId: string = E2E_MAP_ID) {
  30  |   await page.goto(`/maps/${mapId}`);
> 31  |   await page.waitForSelector('[class*="tabulator"]', {timeout: 30_000});
      |              ^ TimeoutError: page.waitForSelector: Timeout 30000ms exceeded.
  32  |   const closeHealth = page.locator('div.fixed.right-0.w-64').locator('button:has(svg.lucide-x)');
  33  |   // The panel mounts a moment after the matrix does — wait for it, then close it.
  34  |   await closeHealth.waitFor({state: 'visible', timeout: 8_000}).catch(() => {});
  35  |   if (await closeHealth.isVisible().catch(() => false)) {
  36  |     await closeHealth.click();
  37  |     await page.waitForTimeout(300); // slide-out transition
  38  |   }
  39  | }
  40  | 
  41  | /**
  42  |  * Switch the AI chat panel between Interview and Chat mode.
  43  |  *
  44  |  * new-ui: the two old Interview / Chat buttons are now ONE mode badge in
  45  |  * the panel header that opens a "Switch Mode" popover.
  46  |  */
  47  | export async function setChatMode(page: Page, mode: 'Interview' | 'Chat') {
  48  |   const panel = page.locator('div.w-96');
  49  |   // header buttons with a chevron: [0] session picker, [1] mode badge
  50  |   const badge = panel.locator('button:has(svg.lucide-chevron-down)').nth(1);
  51  |   if (((await badge.innerText()).trim().toLowerCase()) === mode.toLowerCase()) return;
  52  |   await badge.click();
  53  |   await panel.locator('div.absolute.w-56').getByRole('button', {name: mode, exact: true}).click();
  54  |   // close the popover (its backdrop swallows clicks until it is closed)
  55  |   await page.locator('div.fixed.inset-0.z-40').click({position: {x: 5, y: 5}, force: true}).catch(() => {});
  56  | }
  57  | 
  58  | /**
  59  |  * The AI specs exercise the LIVE AI backend. When that backend answers
  60  |  * with its provider-billing error instead of a real reply (seen
  61  |  * 2026-11-16: "Your credit balance is too low to access the Anthropic
  62  |  * API"), nothing about the chat screens can be judged, so skip with the
  63  |  * reason rather than fail on (or, worse, pass on) an error string. The
  64  |  * specs run again as soon as the backend answers properly.
  65  |  */
  66  | export function skipIfAiUnavailable(reply: unknown) {
  67  |   const text = typeof reply === 'string' ? reply : '';
  68  |   test.skip(
  69  |     /credit balance is too low|plans & billing|insufficient credits/i.test(text),
  70  |     'Live AI backend is returning its provider-billing error ("credit balance is too low") — not a screen problem; re-run after the AI account is topped up.',
  71  |   );
  72  | }
  73  | 
  74  | /**
  75  |  * Some specs were built on fixture maps that lived in another account
  76  |  * (EXC-1's map 219 and its Triage/Repair partners). The shared test
  77  |  * account does not have them, and a spec cannot judge a screen without
  78  |  * its fixture — so skip, saying which map is missing, instead of
  79  |  * creating plans against nothing and failing deep inside the flow.
  80  |  */
  81  | export async function skipIfMapMissing(
  82  |   request: import('@playwright/test').APIRequestContext,
  83  |   mapId: number | string,
  84  |   token: string | undefined,
  85  | ) {
  86  |   const res = await request.get(`https://xdjc-i7zz-jhm2.n7e.xano.io/api:ER4MRRWZ/journey_map/${mapId}`, {
  87  |     headers: {Authorization: `Bearer ${token}`},
  88  |   });
  89  |   test.skip(!res.ok(), `Fixture map ${mapId} is not in the test account (HTTP ${res.status()}) — re-create the EXC-1 fixture maps there to run this.`);
  90  | }
  91  | 
  92  | /**
  93  |  * Planner specs: a FRESH plan for each run, so leftover cards from earlier
  94  |  * runs (which fill a shared plan to its daily capacity and trigger the
  95  |  * "Place anyway?" prompt, TW-1) can never affect a spec.
  96  |  *
  97  |  * Finds the first plan in the account that accepts at least one map (the
  98  |  * same pick the specs used to make), then creates a new plan, attaches the
  99  |  * same maps and adds one person. Returns the new plan id, or null when no
  100 |  * plan has a map. The fresh plan is named "E2E fresh <label> <timestamp>"
  101 |  * and is archived by `archiveFreshPlan` when the spec ends.
  102 |  */
  103 | export async function createFreshPlan(
  104 |   page: Page,
  105 |   plannerApi: string,
  106 |   auth: Record<string, string>,
  107 |   label: string,
  108 | ): Promise<number | null> {
  109 |   const plans = (await (await page.request.get(`${plannerApi}/workspace`, {headers: auth})).json())
  110 |     .workspaces as Array<{workspace: {id: number; name: string}}>;
  111 |   let mapIds: number[] = [];
  112 |   for (const entry of plans) {
  113 |     if (entry.workspace.name.startsWith('E2E fresh')) continue;
  114 |     const res = await page.request.get(`${plannerApi}/workspace/${entry.workspace.id}/map`, {headers: auth});
  115 |     const maps = (await res.json()).maps as Array<{map_id: number}>;
  116 |     if (maps.length > 0) {
  117 |       mapIds = maps.map((m) => m.map_id);
  118 |       break;
  119 |     }
  120 |   }
  121 |   if (mapIds.length === 0) return null;
  122 |   const created = await page.request.post(`${plannerApi}/workspace`, {
  123 |     headers: auth,
  124 |     data: {name: `E2E fresh ${label} ${Date.now()}`},
  125 |   });
  126 |   if (!created.ok()) throw new Error(`fresh plan create failed: ${created.status()} ${await created.text()}`);
  127 |   const body = await created.json();
  128 |   const planId: number = (body.workspace ?? body).id;
  129 |   const attach = await page.request.post(`${plannerApi}/workspace/${planId}/map`, {
  130 |     headers: auth,
  131 |     data: {map_ids: mapIds},
```