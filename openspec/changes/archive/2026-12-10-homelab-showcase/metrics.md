# Metrics (S17)

Measured once on **2026-12-09** (UTC) from the public GitHub API, read-only (`gh api`, `gh run list/view`, `gh release list`; no reruns, no writes). Content units copy values from here; a number appears on a page only as written below. Needs `gh` (logged in) and `jq`. Past runs do not change, so every command below returns the same output when re-run; each is bounded by `< "2026-12-10"` so later runs cannot leak in.

Conventions: median = middle value (mean of the two middle values for even n); p90 = nearest rank, `ceil(0.9·n)`-th smallest; durations are seconds from the API timestamps.

## Headline values

| # | Metric | Value | Range | Status |
|---|---|---|---|---|
| 1 | Deploy runs of `deploy.yml` since CD | **84 runs** (71 success, 12 failure, 1 cancelled); median duration **125 s** over the 71 successful runs (p90 228 s) | 2026-10-04 to 2026-12-09 | measured 2026-12-09 |
| 2 | Release tag to finished deploy | median **1056.5 s (17.6 min)** over **32** paired releases (p90 1776 s; min 366 s; max 158022 s); 1036 s over the 31 without the one outlier | tags pushed 2026-10-07 to 2026-11-25 | measured 2026-12-09 |
| 3a | Creative-Archive PR check, before the overhaul | median **924.5 s (15.4 min)**, p90 **2834 s (47.2 min)**; e2e step median 821 s; 20 check runs on 16 PRs | 2026-11-01 to 2026-12-06 | measured 2026-12-09 |
| 3b | Creative-Archive PR check, after the overhaul | median **447 s (7.5 min)**; e2e step median 281 s; 7 check runs on 5 PRs (the 5-PR threshold, met exactly; one day of data, see block 3) | 2026-12-09 | measured 2026-12-09, thin sample |
| 4 | Rollbacks | **1** in the run data: a deliberately broken proof deploy on 2026-10-04; no other run shows one | 2026-10-04 to 2026-12-09 | measured 2026-12-09 |

Common helper for the median/p90 in the blocks below:

```bash
STATS='def median: sort | if length==0 then null elif length%2==1 then .[length/2|floor] else (.[length/2-1]+.[length/2])/2 end; def p90: sort | if length==0 then null else .[(0.9*length|ceil)-1] end;'
```

## 1. Deploy runs since CD started

- **Value:** 84 runs; 71 success, 12 failure, 1 cancelled. Median duration 125 s over successful runs (p90 228 s); 120 s over all 84.
- **Measured:** 2026-12-09. **Range:** runs created 2026-10-04T19:06:02Z (first) to 2026-12-09T19:00:07Z (last).
- **Method:** list every run of `Rue-Asha/Homelab-Managment` `deploy.yml` created in the range, take duration as `updated_at - run_started_at` (for a re-run this is the final attempt only; matches the API's `run_duration_ms` on the two runs checked, 418000 and 125000 ms), median over the successful runs.
- Runs that only plan and skip the deploy job count too, so the median mixes short and full deploys. Of the 12 failures, 6 fall on 2026-10-04 and 2026-10-05 (the first two days of CD, one of them the deliberate rollback proof of block 4) and 6 on 2026-11-01 to 2026-12-07.

```bash
gh api --paginate 'repos/Rue-Asha/Homelab-Managment/actions/workflows/deploy.yml/runs?per_page=100' --jq '.workflow_runs[]' \
| jq -s -c "$STATS"'
  def secs: (.updated_at|fromdateiso8601) - (.run_started_at|fromdateiso8601);
  map(select(.created_at >= "2026-10-04" and .created_at < "2026-12-10" and .status=="completed")) as $r
  | { runs: ($r|length), first: ($r|map(.created_at)|min), last: ($r|map(.created_at)|max),
      by_conclusion: ($r|group_by(.conclusion)|map({(.[0].conclusion): length})|add),
      success_median_s: ($r|map(select(.conclusion=="success")|secs)|median),
      success_p90_s: ($r|map(select(.conclusion=="success")|secs)|p90),
      all_median_s: ($r|map(secs)|median) }'
# {"runs":84,"first":"2026-10-04T19:06:02Z","last":"2026-12-09T19:00:07Z","by_conclusion":{"cancelled":1,"failure":12,"success":71},"success_median_s":125,"success_p90_s":228,"all_median_s":120}
gh run list --repo Rue-Asha/Homelab-Managment --workflow deploy.yml --limit 200 --json conclusion,createdAt \
  --jq '[.[]|select(.createdAt<"2026-12-10")]|length'   # cross-check of the count: 84
```

## 2. Time from release tag to the finished deploy

- **Value:** median 1056.5 s (17.6 min) over 32 pairs; p90 1776 s, min 366 s, max 158022 s. Without the one outlier (life-manager v0.10.1, bump PR #75 open about 44 h before it auto-merged; cause not examined) the median of 31 is 1036 s. Parts, as medians (they do not add up to the total): tag push to bump PR merged 871.5 s, bump PR merged to deploy finished 133 s.
- **Measured:** 2026-12-09. **Range:** tags pushed 2026-10-07T01:16:39Z to 2026-11-25T18:58:51Z; the last release of any app is 2026-11-25, so this is every pairable release since the bump automation started.
- **Method:** for each app release, start = creation time of that tag's `release.yml` run in the app repo (a tag-push trigger, so the tag push time), end = `updated_at` of the successful `deploy.yml` run whose `head_sha` is the merge commit of the Homelab bump PR `chore(<app>): bump to <tag>` (branch `bump/...`, squash auto-merge).
- **Pairing rule (all must hold):** the app's `release.yml` run for the tag is `success`; a merged Homelab PR titled `chore(<app>): bump to <tag>` exists on a `bump/` branch; a `deploy.yml` push run exists on that PR's merge commit and is `success`. The time includes the release workflow's wait for the green CI run on the tagged commit, which is the bulk of it for the e2e-heavy apps. For all 32 pairs the run logs of that deploy run list exactly the app's own playbook as the one to run.
- **Not paired (12 of the 44 releases, `gh release list`):** life-manager v0.1.0, v0.2.0 (before the bump automation, no bump PR); v0.2.1 (pinned by a hand-written feature PR #24); v0.2.2 (release run failed in the bump job, PR merged by hand); rues-arcade v0.1.0, v0.2.0 (no bump PR); v0.3.0 (release run failed in the bump job, hand-written PR #34); v0.7.2 (release run failed, no bump PR); rues-cooking-hub v0.1.0 (release run failed, pinned by feature PR #54); notes-archive v0.1.0 (no bump PR), v0.2.0 (bump PR #73 closed unmerged); creative-archive v0.1.0 (no bump PR).

```bash
D=$(mktemp -d); H=Rue-Asha/Homelab-Managment
gh api --paginate "repos/$H/actions/workflows/deploy.yml/runs?per_page=100" --jq '.workflow_runs[]' | jq -s . > $D/deploy.json
gh api --paginate "repos/$H/pulls?state=all&per_page=100" --jq '.[]' | jq -s . > $D/prs.json
for r in Life-Manager Notes-Archive Rues-Arcade Rues-Cooking-Hub Creative-Archive; do
  gh api --paginate "repos/Rue-Asha/$r/actions/workflows/release.yml/runs?per_page=100" --jq ".workflow_runs[]|{app:(\"$r\"|ascii_downcase),tag:.head_branch,conclusion,t0:.created_at}"
done > $D/rel.jsonl
jq -s -r --slurpfile dep $D/deploy.json --slurpfile prs $D/prs.json "$STATS"'
  . as $rel
  | [ $prs[0][] | select(.head.ref|startswith("bump/")) | select(.merged_at != null)
      | (.title | capture("^chore\\((?<app>[a-z-]+)\\): bump to (?<tag>v[0-9.]+)")) as $k | . as $pr
      | ($rel[] | select(.app==$k.app and .tag==$k.tag and .conclusion=="success")) as $r
      | ($dep[0][] | select(.head_sha==$pr.merge_commit_sha and .event=="push" and .conclusion=="success")) as $d
      | {app:$k.app, tag:$k.tag, pr:$pr.number, tag_pushed:$r.t0, pr_merged:$pr.merged_at, deploy_done:$d.updated_at,
         total:(($d.updated_at|fromdateiso8601)-($r.t0|fromdateiso8601)),
         to_merge:(($pr.merged_at|fromdateiso8601)-($r.t0|fromdateiso8601)),
         deploy:(($d.updated_at|fromdateiso8601)-($pr.merged_at|fromdateiso8601))} ] | sort_by(.tag_pushed) as $p
  | ($p[] | [.app,.tag,.pr,.tag_pushed,.pr_merged,.deploy_done,.total]|@tsv),
    ({pairs:($p|length), first_tag:($p|map(.tag_pushed)|min), last_deploy:($p|map(.deploy_done)|max),
      total_median_s:($p|map(.total)|median), total_p90_s:($p|map(.total)|p90), total_min_s:($p|map(.total)|min), total_max_s:($p|map(.total)|max),
      to_merge_median_s:($p|map(.to_merge)|median), deploy_median_s:($p|map(.deploy)|median)}|tojson)' $D/rel.jsonl
# last line: {"pairs":32,"first_tag":"2026-10-07T01:16:39Z","last_deploy":"2026-11-25T19:12:42Z","total_median_s":1056.5,"total_p90_s":1776,"total_min_s":366,"total_max_s":158022,"to_merge_median_s":871.5,"deploy_median_s":133}
for r in Life-Manager Notes-Archive Rues-Arcade Rues-Cooking-Hub Creative-Archive; do gh release list --repo Rue-Asha/$r --limit 100 --json tagName --jq length; done   # 16 5 13 4 6 = 44 releases
```

The 32 pairs (all times UTC; bump PRs are in `Homelab-Managment`):

| app | tag | bump PR | tag pushed | bump PR merged | deploy finished | seconds |
|---|---|---|---|---|---|---|
| rues-arcade | v0.3.1 | #35 | 2026-10-07T01:16:39Z | 2026-10-07T01:39:26Z | 2026-10-07T01:41:29Z | 1490 |
| rues-arcade | v0.4.0 | #36 | 2026-10-07T03:05:05Z | 2026-10-07T03:32:32Z | 2026-10-07T03:34:40Z | 1775 |
| rues-arcade | v0.5.0 | #37 | 2026-10-08T17:19:33Z | 2026-10-08T17:44:22Z | 2026-10-08T17:47:00Z | 1647 |
| rues-arcade | v0.5.1 | #38 | 2026-10-09T17:47:15Z | 2026-10-09T18:03:19Z | 2026-10-09T18:05:12Z | 1077 |
| rues-arcade | v0.6.0 | #39 | 2026-10-10T13:18:37Z | 2026-10-10T13:22:50Z | 2026-10-10T13:24:43Z | 366 |
| life-manager | v0.2.3 | #42 | 2026-10-11T14:24:28Z | 2026-10-11T14:31:06Z | 2026-10-11T14:32:51Z | 503 |
| life-manager | v0.3.0 | #43 | 2026-10-11T17:18:32Z | 2026-10-11T17:27:51Z | 2026-10-11T17:29:46Z | 674 |
| rues-arcade | v0.7.0 | #44 | 2026-10-16T19:41:56Z | 2026-10-16T19:49:22Z | 2026-10-16T19:51:42Z | 586 |
| rues-arcade | v0.7.1 | #45 | 2026-10-16T21:58:06Z | 2026-10-16T22:25:40Z | 2026-10-16T22:27:42Z | 1776 |
| life-manager | v0.4.0 | #46 | 2026-10-18T14:20:37Z | 2026-10-18T14:27:26Z | 2026-10-18T14:29:39Z | 542 |
| life-manager | v0.5.0 | #48 | 2026-10-18T17:43:49Z | 2026-10-18T17:54:42Z | 2026-10-18T17:56:34Z | 765 |
| life-manager | v0.6.0 | #49 | 2026-10-18T20:58:28Z | 2026-10-18T21:10:35Z | 2026-10-18T21:12:28Z | 840 |
| life-manager | v0.7.0 | #51 | 2026-10-19T00:22:31Z | 2026-10-19T00:36:16Z | 2026-10-19T00:39:47Z | 1036 |
| life-manager | v0.7.1 | #53 | 2026-10-19T21:42:20Z | 2026-10-19T21:55:18Z | 2026-10-19T21:58:56Z | 996 |
| rues-arcade | v0.7.3 | #55 | 2026-10-20T06:27:40Z | 2026-10-20T06:38:04Z | 2026-10-20T06:40:04Z | 744 |
| life-manager | v0.8.0 | #56 | 2026-10-25T17:53:01Z | 2026-10-25T18:08:37Z | 2026-10-25T18:12:26Z | 1165 |
| life-manager | v0.9.0 | #57 | 2026-10-26T10:26:26Z | 2026-10-26T10:41:44Z | 2026-10-26T10:45:35Z | 1149 |
| creative-archive | v0.1.1 | #61 | 2026-11-02T15:36:10Z | 2026-11-02T15:53:38Z | 2026-11-02T15:56:05Z | 1195 |
| creative-archive | v0.1.2 | #62 | 2026-11-02T18:05:32Z | 2026-11-02T18:25:08Z | 2026-11-02T18:27:36Z | 1324 |
| rues-cooking-hub | v0.2.0 | #64 | 2026-11-03T11:34:23Z | 2026-11-03T11:54:37Z | 2026-11-03T11:56:47Z | 1344 |
| notes-archive | v0.1.1 | #66 | 2026-11-03T21:03:09Z | 2026-11-03T21:20:47Z | 2026-11-03T21:22:55Z | 1186 |
| creative-archive | v0.1.3 | #70 | 2026-11-14T13:38:25Z | 2026-11-14T13:48:55Z | 2026-11-14T13:51:07Z | 762 |
| rues-cooking-hub | v0.3.0 | #71 | 2026-11-14T15:14:25Z | 2026-11-14T15:25:31Z | 2026-11-14T15:27:42Z | 797 |
| life-manager | v0.10.0 | #72 | 2026-11-14T15:59:20Z | 2026-11-14T16:10:18Z | 2026-11-14T16:13:47Z | 867 |
| creative-archive | v0.2.0 | #74 | 2026-11-15T14:40:49Z | 2026-11-15T14:51:29Z | 2026-11-15T14:53:52Z | 783 |
| life-manager | v0.10.1 | #75 | 2026-11-15T14:44:20Z | 2026-11-17T10:34:11Z | 2026-11-17T10:38:02Z | 158022 |
| rues-arcade | v0.7.4 | #76 | 2026-11-16T08:59:33Z | 2026-11-16T09:30:46Z | 2026-11-16T09:32:54Z | 2001 |
| notes-archive | v0.3.0 | #77 | 2026-11-17T09:54:46Z | 2026-11-17T10:15:27Z | 2026-11-17T10:17:40Z | 1374 |
| rues-cooking-hub | v0.4.0 | #78 | 2026-11-17T12:32:15Z | 2026-11-17T13:08:46Z | 2026-11-17T13:11:21Z | 2346 |
| creative-archive | v0.3.0 | #79 | 2026-11-17T15:45:42Z | 2026-11-17T15:57:01Z | 2026-11-17T15:59:23Z | 821 |
| notes-archive | v0.4.0 | #80 | 2026-11-19T19:04:42Z | 2026-11-19T19:22:56Z | 2026-11-19T19:25:09Z | 1227 |
| life-manager | v0.11.0 | #82 | 2026-11-25T18:58:51Z | 2026-11-25T19:09:09Z | 2026-11-25T19:12:42Z | 831 |

## 3. Creative-Archive PR check duration, before and after the overhaul

- **Value, before:** median 924.5 s (15.4 min), p90 2834 s (47.2 min), e2e step median 821 s (n=15 successful steps); 20 check runs on 16 PRs, range 2026-11-01T01:39:35Z to 2026-12-06T11:52:16Z. Counting only the 12 successful runs: median 939.5 s, p90 2834 s. Wall time of the whole run including waiting for the single check runner: median 1062 s, p90 3647 s.
- **Value, after:** median 447 s (7.5 min), min 198 s, max 518 s, e2e step median 281 s (n=5 successful steps); 7 check runs on 5 PRs (#12, #14, #16, #18, #19), range 2026-12-09T17:46:00Z to 2026-12-09T19:53:07Z. Wall time including queue: median 477 s. No p90 (n=7).
- **Measured:** 2026-12-09. **Overhaul merged:** PR #17 on 2026-12-09T17:43:41Z (follow-up #19 merged 19:36:29Z).
- **Method:** every `ci.yml` run on a `pull_request` event is one sample; its duration is the check job's `completed_at - started_at` from the jobs API (final attempt, failed runs included, queue wait excluded), the job named `ci / ci` marking the old layout (check `ci / ci / ci`) and `checks / build-and-test` the new one; "after" counts only new-layout runs created after the merge of #17, so the runs of #17 itself are left out.
- **Caveats for the page:** (a) the after sample is one afternoon, 5 PRs: #18 and #19 are new PRs, #12, #14 and #16 are open dependabot PRs whose checks re-ran on the new layout after the merge; 2 of the 7 runs failed (counted, like the before set). The spec allows `pending` or a number at 5 or more PRs; this is exactly 5. (b) The before and after checks do not cover the same tests: after the overhaul the full e2e suite (including `@nightly`) runs in a separate nightly workflow, not on PRs. (c) The latest push run on main (2026-12-09T20:01:38Z, after #18 merged) concluded `failure`; it is not part of the PR numbers. (d) An earlier analysis gave 15.6 min / 47 min / 821 s: p90 and e2e step reproduce, the median differs by 0.2 min through the counting rule (this one counts all 20 runs, the rerun's final attempt included).

```bash
R=Rue-Asha/Creative-Archive; D=$(mktemp -d)
gh api repos/$R/pulls/17 --jq .merged_at 2>/dev/null   # 2026-12-09T17:43:41Z
gh api --paginate "repos/$R/actions/workflows/ci.yml/runs?per_page=100&event=pull_request" \
  --jq '.workflow_runs[]|select(.created_at<"2026-12-10")|{id,branch:.head_branch,created_at,conclusion,wall:((.updated_at|fromdateiso8601)-(.run_started_at|fromdateiso8601))}' > $D/runs.jsonl
for id in $(jq -r .id $D/runs.jsonl); do
  gh api "repos/$R/actions/runs/$id/jobs?per_page=100" --jq '.jobs[]|select(.name=="ci / ci" or .name=="checks / build-and-test")|{id:'$id',layout:(if .name=="ci / ci" then "before" else "after" end),job:((.completed_at|fromdateiso8601)-(.started_at|fromdateiso8601)),e2e:([.steps[]|select(.name=="e2e against the unpacked tarball" and .conclusion=="success")|((.completed_at|fromdateiso8601)-(.started_at|fromdateiso8601))]|first)}'
done > $D/jobs.jsonl
jq -s -c --slurpfile runs <(jq -s . $D/runs.jsonl) "$STATS"'
  def agg: {runs:length, prs:(map(.branch)|unique|length), first:(map(.created_at)|min), last:(map(.created_at)|max),
            job_median_s:(map(.job)|median), job_p90_s:(map(.job)|p90), job_min_s:(map(.job)|min), job_max_s:(map(.job)|max),
            wall_median_s:(map(.wall)|median), wall_p90_s:(map(.wall)|p90),
            e2e_step_median_s:(map(.e2e|select(.!=null))|median), e2e_steps:(map(.e2e|select(.!=null))|length)};
  ($runs[0]|map({key:(.id|tostring),value:.})|from_entries) as $r
  | map(. + $r[.id|tostring]) as $a
  | { before: ($a|map(select(.layout=="before"))|agg),
      before_success_only: ($a|map(select(.layout=="before" and .conclusion=="success"))|agg),
      after: ($a|map(select(.layout=="after" and .created_at>="2026-12-09T17:43:41Z"))|agg),
      after_success_only: ($a|map(select(.layout=="after" and .created_at>="2026-12-09T17:43:41Z" and .conclusion=="success"))|agg) }' $D/jobs.jsonl | jq .
# before: runs 20, prs 16, job_median_s 924.5, job_p90_s 2834, e2e_step_median_s 821 (15), wall_median_s 1062, wall_p90_s 3647
# after:  runs 7, prs 5, job_median_s 447, job_min_s 198, job_max_s 518, e2e_step_median_s 281 (5), wall_median_s 477
```

## 4. Rollbacks

- **Value:** 1 rollback in the run data, and it was provoked: `deploy.yml` run on 2026-10-04T20:09:26Z, started by the merge of PR #10 `test(life-manager): rollback proof` ("deliberately broken, to prove the rollback"); the smoke check failed, `current` was pointed back at the previous release, the run went red; PR #11 reverted it. None of the other 11 failed runs rolled back. Two failed first deployments (2026-11-01T12:30:13Z and 2026-11-03T20:42:04Z, new apps with no previous release) logged `Nothing was rolled back`. Safe wording for a page: the mechanism exists and fired once, in a deliberate test on 2026-10-04; no unplanned rollback in the 84 runs.
- **Measured:** 2026-12-09. **Range:** 2026-10-04 to 2026-12-09 (all 84 runs).
- **Method:** a rollback can only happen inside a failed run, and the verify task of every app role ends its failure message with either `Rolled back to <path>.` or `Nothing was rolled back`; count the failed `deploy.yml` runs whose log contains `Rolled back to`.
- **Limits:** the log of one failed run (2026-10-04T20:14:54Z, a manual dispatch whose deploy job failed before running a step) is no longer available, so it counts as 0; run logs are kept 90 days by default, so the earliest runs (2026-10-04) can no longer be re-read after about 2027-01-02.

```bash
for id in $(gh run list --repo Rue-Asha/Homelab-Managment --workflow deploy.yml --status failure --limit 100 --json databaseId,createdAt --jq '.[]|select(.createdAt<"2026-12-10")|.databaseId' | sort -n); do
  n=$(gh run view $id --repo Rue-Asha/Homelab-Managment --log 2>/dev/null | grep -c 'Rolled back to' || true); echo "$id $n"
done
# 12 failed runs listed; only 37231019000 (the 2026-10-04 proof) prints a non-zero count (2 matching lines: the task error and the fatal line)
```
