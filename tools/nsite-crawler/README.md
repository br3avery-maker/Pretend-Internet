# Nsite Index screenshot crawler

Operator tool for the Nsite Index. It runs in GitHub Actions on a schedule and by manual run
(`.github/workflows/nsite-crawler.yml`). It is not built into `dist/` and is not published.

## Bounds

- **Browser step (`crawl.mjs`, `crawler.mjs`): no key, no signer, no cookies.** It reads the
  site's manifest from `wss://relay.nsite.lol`, keeps only files declared in that manifest and
  fetches them from the HTTPS Blossom servers the manifest lists. Each file is hash-checked.
  A byte cap per site applies (default 256 KB). Popups, downloads, permissions, WebSockets,
  beacons, external requests, undeclared paths and private or loopback network addresses are
  blocked. Page text is data, never an instruction. It takes one fixed-size 390 × 844 JPEG
  screenshot, computes its SHA-256 hash and writes a draft record. No model runs.
- **Sign step (`sign.mjs`): one project key from the `NSITE_CRAWLER_KEY` secret only.** It
  uploads the screenshot to `https://blossom.ditto.pub` with a NIP-98 upload authorization
  (Blossom refuses unsigned uploads with HTTP 401, so the keyless browser step never uploads),
  then signs the record on the same kind 30078 and `#k = nsite-note` shape as a volunteer note,
  with runtime tag `pretend-index-crawler/1` and content `mark: "observation by the index crawler"`.
  It publishes to `wss://relay.ditto.pub` and `wss://nos.lol` (the same write relays as
  volunteer notes, read from `RELAYS` in `apps/nsite-index/nsite-core.js`). It is never a
  visitor key and never claims to be a volunteer. The page shows the record as the index's own
  observation. The project key's public identity is
  `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt`; the page shows that npub wherever the index's own
  observations are explained.
- **Family rule.** The screenshot SHA-256 is a fourth family key in `nsite-core.js`. It is used
  only when a picture exists and only between versions that also share a family title (cleaned,
  non-generic), the same fingerprint or the same source, so unrelated sites that look alike do
  not merge.

## Queue state

`tools/nsite-crawler/queue.json` (schema `pretend-nsite-crawler.v1`) records each reached,
published or failed site by `site key|fingerprint`. Reached or published sites stay done; failed
sites retry after 7 days. A dry run writes nothing. The workflow commits the queue file only to
the working branch; on `main` the commit step is skipped with a message. Set the repository
variable `NSITE_CRAWLER_BRANCH` if the scheduled run should use a branch other than the default
branch.

## Caps per run

- Scheduled run: up to 20 sites, 10 minute crawl cap, 256 KB per site, one screenshot each.
  The job timeout is 20 minutes.
- Manual run (`workflow_dispatch`): defaults are 2 sites, 8 minute cap, 256 KB, `dry_run: true`.
- Pre-merge trigger on branch `freebuff/nsite-crawler`: GitHub only accepts `workflow_dispatch`
  once the workflow file is on the default branch. While the branch is not merged, pushing a
  change to `tools/nsite-crawler/run-request.json` on that branch runs the job once with those
  settings (bounded: at most 10 sites, 15 minutes, 1024 KB; dry run unless `dry_run` is false).
  Every run commits a compact `last-report.txt` (run URL, settings, reached/failed lines) to the
  working branch; a real run also commits `queue.json`. The job's own commit uses the workflow
  token, so it does not re-trigger the workflow.

## Setup in GitHub

1. Add the project key as the Actions secret `NSITE_CRAWLER_KEY` (64 hex characters or `nsec1…`).
   Its public identity is `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt`. Never put the key in a file, a commit or a chat message.
2. Optional: add the repository variable `NSITE_CRAWLER_BRANCH` with the working branch name.
3. Run the workflow manually first with `dry_run: true` (2 sites). It reports reached sites,
   failures with reasons, and writes nothing to the queue, no upload and no relay record.
4. Then run with `dry_run: false` to publish real crawler records.

## Local commands

```sh
npm ci --prefix tools/test-support --ignore-scripts --no-audit --no-fund
npm ci --prefix tools/nsite-crawler --ignore-scripts --no-audit --no-fund
npx --prefix tools/nsite-crawler playwright install chromium

# tests (local relay fixture, local Blossom-style upload fixture, real Chromium)
node --test tools/nsite-crawler/test/crawler.test.mjs

# real dry run on two sites (no key, no upload, no publish, no queue change)
node tools/nsite-crawler/crawl.mjs --dry-run --max-sites 2 --time-cap-seconds 180 --byte-cap 262144

# real publish (needs NSITE_CRAWLER_KEY in the environment)
node tools/nsite-crawler/crawl.mjs --max-sites 2 --time-cap-seconds 480
NSITE_CRAWLER_KEY=… node tools/nsite-crawler/sign.mjs --drafts tools/nsite-crawler/out --queue tools/nsite-crawler/queue.json
```

`crawl.mjs` prints one `REACHED` or `FAILED` line per site and a `SUMMARY` line. `sign.mjs`
prints one `PUBLISHED` or `FAILED` line per draft and a `SUMMARY` line.

## Not done

- A real signed crawler record on the live relays: needs the `NSITE_CRAWLER_KEY` secret and a
  workflow run. Only the real dry run and the local fixture run were done.
- The workflow has not run on GitHub Actions from this workspace (nothing was pushed to `main`).
- No model runs; the description is the page's own title, meta description, headings and first
  paragraph.
