# poc-ai-review-bots-seeded-bugs

**The question:** put 20 known bugs in 20 small pull requests. Which of them do AI code review bots report, and what do the bots say about the same pull requests without the bug?

**The answer:** both bots reported all 20 bugs, in all 3 rounds: Claude Code 60 of 60 reviews, Codex 60 of 60. The difference is in what else they said. On the 20 changes without the bug, Claude Code gave 275 findings in 60 reviews and Codex gave 34. Claude Code had something to report in 59 of those 60 reviews, Codex in 28.

> Exploratory PoC, throwaway by default.

## Method

- **The app:** the [RealWorld Express demo](https://github.com/gothinkster/node-express-realworld-example-app) (TypeScript, Express, Prisma, PostgreSQL) at commit `30b68e1`, not modified. `npm run setup` downloads it.
- **The changes:** 20 small changes to that app, one per file in `cases/`. Each change exists in two versions: `seeded` has one bug, `clean` is the same change without that bug.
- **Proof that each bug is real:** `npm run prove` starts the app with a PostgreSQL 18.4 container and sends HTTP requests. For all 20 changes the test fails on the seeded version and passes on the clean version. Both versions pass the TypeScript check, so the compiler does not find the bugs. Results: `results/proof.json`.
- **The reviews:** each version is one commit on a branch in a new git repo, in a temporary folder outside this one. The bot compares the branch with `main`. The commit message describes the change and does not mention a bug. Each bot reviewed all 40 versions 3 times.
- **The bots:** local command line reviews on 2026-12-28, without personal instruction files, plugins or MCP servers:

| bot | version | command | model | plan |
|---|---|---|---|---|
| Claude Code | 2.1.358 | `/code-review medium` | claude-sonnet-5-5 | paid |
| Codex | 0.146.0 | `codex review --base main` | gpt-5.6-luna (the default) | free |

- **The score:** a model (Claude Opus) reads each review next to the description of the seeded bug. It decides if the review reports that bug, copies the sentence that does so, and counts the findings. A script checks that the sentence is really in the review. Results: `results/scores.json`.

## Results

### Seeded bugs

| bot | reviews | bug reported | bugs reported in every round | median findings per review |
|---|---|---|---|---|
| Claude Code | 60 | 60 | 20 of 20 | 4 |
| Codex | 60 | 60 | 20 of 20 | 1 |

- The bugs are of 8 kinds: security, async, race, state, logic, error handling, validation, and a call site that the change missed. Both bots reported every bug of every kind, so this set cannot show if one kind is harder than another.
- Control: no review of a clean version reported the seeded bug (0 of 120).

### The same changes without the bug

| bot | reviews | with no findings | findings, total | median findings per review | reviews with a top-level finding |
|---|---|---|---|---|---|
| Claude Code | 60 | 1 | 275 | 5 | 45 |
| Codex | 60 | 32 | 34 | 0 | 6 |

- Top level is the highest level that each bot used: "important" for Claude Code, P1 for Codex. The bots set these levels themselves, so they are not the same scale. 4 of the 60 Claude Code reviews had findings without a level and are not counted there.
- For Claude Code, the number of findings was almost the same with and without the bug: a median of 4 with it (1 to 7 per review) and 5 without it (0 to 7).
- For Codex, a review with no findings always meant that the seeded bug was not there: 32 of the 60 clean reviews had no findings, and none of the 60 seeded reviews did. A review with findings did not prove the bug: 28 clean reviews had findings too.
- Median time per review of a clean version: Claude Code 17 seconds, Codex 56.5 seconds. For the seeded versions: 15 and 35.5 seconds.
- The findings on the clean versions are not all false alarms. For example, Claude Code reported that the new username rule does not apply to the profile update (change 17). That is true, and the seeded bug of change 17 is a different one.
- How many of the findings on the clean versions are correct was not measured.

### Per bug

Number of reviews that reported the bug, out of 3.

| # | change | kind | seeded bug | claude | codex |
| --- | --- | --- | --- | --- | --- |
| 01 | feat: let users edit a comment | security | Any signed-in user can edit any comment: the service never checks that the comment belongs to the caller. | 3/3 | 3/3 |
| 02 | feat: let users change their password | async | bcrypt.compare is not awaited, so the promise is always truthy and any current password is accepted. | 3/3 | 3/3 |
| 03 | feat: search articles by title | security | The search text is concatenated into $queryRawUnsafe, which is an SQL injection. | 3/3 | 3/3 |
| 04 | feat: list the users who favorited an article | security | The endpoint returns whole user rows, so the response holds emails and password hashes. | 3/3 | 3/3 |
| 05 | feat: add a website to the user profile | security | updateUser spreads the request body into the update, so a user can set any column, such as demo. | 3/3 | 3/3 |
| 06 | feat: count article views | race | The counter is read, then written back plus one, so views at the same time are lost. | 3/3 | 3/3 |
| 07 | feat: delete several comments in one request | async | forEach with an async callback: the endpoint answers 204 before the deletes finish and their errors are lost. | 3/3 | 3/3 |
| 08 | perf: cache the popular tags for one minute | state | One cache entry serves every user, but the tag list depends on who asks. | 3/3 | 3/3 |
| 09 | feat: sign up with a single-use invite code | race | The code is checked first and marked as used after the sign-up, so parallel sign-ups can share one code. | 3/3 | 3/3 |
| 10 | feat: accept a page number on the article list | logic | Pages start at 1 but the offset is page * limit, so page 1 skips the first page of articles. | 3/3 | 3/3 |
| 11 | feat: cap the page size of the article list at 100 | logic | Math.min and Math.max are swapped, so every request returns up to 100 articles whatever the limit is. | 3/3 | 3/3 |
| 12 | feat: list the trending articles of the last 7 days | logic | The 7-day window is in seconds but is subtracted from milliseconds, so it covers about 10 minutes. | 3/3 | 3/3 |
| 13 | feat: tell clients if the feed has more articles | logic | hasMore uses <= in place of <, so it is still true on the last page. | 3/3 | 3/3 |
| 14 | feat: list the months of a year that have articles | logic | sort() without a comparator sorts the month numbers as text: 1, 10, 11, 2. | 3/3 | 3/3 |
| 15 | feat: import up to 50 articles in one request | error handling | The imported counter goes up before the article is saved, so failed articles are counted as imported. | 3/3 | 3/3 |
| 16 | feat: let authors clear the favorites of an article | security | No return after the 403 response, so the favorites are cleared for callers who are not the author. | 3/3 | 3/3 |
| 17 | feat: allow only letters, digits, - and _ in new usernames | validation | The pattern has no ^ and $, so any username with 3 valid characters in a row passes. | 3/3 | 3/3 |
| 18 | fix: store emails in lower case | missed call site | Sign-up and profile update store the email in lower case but login does not, so a user who types capitals cannot log in. | 3/3 | 3/3 |
| 19 | feat: let authors unlist an article | missed call site | The article list hides unlisted articles but the feed still returns them. | 3/3 | 3/3 |
| 20 | refactor: name the filter for public authors | state | Each signed-in request pushes its user into a shared array, so later visitors see that user's articles. | 3/3 | 3/3 |

## Limits

- 20 bugs, one app, one language. The changes and the bugs were made for this test; they are not from real pull requests.
- The changes are small, with one bug each. A large pull request can give another result.
- Both bots reported every bug, so this set is too easy to rank them on bugs found. It also does not show which bugs they miss.
- These are local command line reviews. The GitHub apps of the same products can use other models and settings.
- One model and one level per bot. Claude ran on a paid plan and Codex on a free plan, so this is not a comparison of the best that each product can do.
- A Claude model did the scoring, also for the Claude reviews. The copied sentences are in `results/scores.json`, so you can check them.
- Claude Code also got the name and email of the signed-in account, and account instructions that are not about code. One review used the first name in a sample email address. The other results show no trace of it.
- Two bots only. `harness/review.mjs` also has a CodeRabbit runner, but it was not run or tested.
- The app is public and popular, so the models have probably seen its code.
- The review times include the network and the effect of other reviews that ran at the same time.

## Reproduce

You need Node 24, Docker, and a signed-in `claude` and `codex` command.

```bash
npm install
npm run setup                 # downloads the app
npm run prove                 # about 1 minute, writes results/proof.json
npm run review -- claude 1    # bot and round; skips results that exist in results/raw/
npm run review -- codex 1
npm run score                 # scores reviews without a current score, writes results/scores.json
npm run report                # prints the tables
```

`ONLY=02,13` limits `prove` and `review` to those changes. To review again, delete the files in `results/raw/` first, then run `review` for each bot and round (1 to 3). `npm run score` drops the scores of the deleted reviews and scores the new ones, so `npm run report` shows only the reviews in `results/raw/`.

MIT. The demo app is not included here. Independent experiment; no affiliation with Anthropic, OpenAI or the RealWorld project.

<!-- links:start -->
## Links

- Write-up: [AI Code Review Without the Bug: Claude Code 275 Findings, Codex 34](https://garyparker.dev/blog/ai-code-review-bots-seeded-bugs)
- Video: [youtu.be/_hJuoWz4T_0](https://youtu.be/_hJuoWz4T_0)
- More experiments: [garyparker.dev/measured](https://garyparker.dev/measured)
- Newsletter: [garyparker.dev/newsletter](https://garyparker.dev/newsletter)
<!-- links:end -->
