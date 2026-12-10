---
title: Delivery
summary: How a change gets from a pull request to a running app, with the numbers behind it.
order: 2
---

A change is built and tested on a check runner. A separate deploy runner applies it, and only after an approval.

## Numbers

Measured by hand from the run history of the deploy workflow, one row per month.

| Month | Deploys | Median (s) | p90 (s) | Failed | Rolled back | Queue wait (s) | Cache hit (%) |
| :---- | ------: | ---------: | ------: | -----: | ----------: | -------------: | ------------: |
| April | 14 | 212 | 301 | 1 | 0 | 8 | 61 |
| May | 21 | 198 | 287 | 0 | 0 | 6 | 64 |
| June | 18 | 191 | 276 | 2 | 1 | 9 | 66 |
| July | 25 | 187 | 269 | 1 | 0 | 5 | 71 |
| August | 31 | 176 | 254 | 0 | 0 | 5 | 74 |
| September | 17 | 171 | 249 | 1 | 1 | 4 | 77 |
