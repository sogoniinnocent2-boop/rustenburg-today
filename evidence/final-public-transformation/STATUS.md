# Final public transformation — evidence

## A. Production

| Item | Value |
| --- | --- |
| Starting commit | `d9950ab` |
| Starting Railway | `e33ae4ee` |
| Final commit | `17b4df5` |
| Final Railway | `048a4a56-a89e-45ca-a1b5-88d3c093b7fc` |
| Deployment status | SUCCESS |
| Production URL | https://www.rustenburgtoday.co.za |
| Database | users=19 preserved, health ok |
| Payments | provider=none, enabled=false (honest gate) |

## B. Visible production verification (HTML)

Confirmed live on `/en`:
- City destinations
- City pulse
- Submission centre
- `/en/events`, `/en/opportunities`, `/en/submit`, `/en/weekend`
- class `home-destinations`

## C. Screenshots

- `before/` — production at baseline `d9950ab` / `e33ae4ee`
- `after/` — production at `17b4df5` / `048a4a56`
- `mobile/` — before/after 390px home + submit

## D. Tests

- 189/189 pass
- typecheck pass

## E. What visitors can see now

1. Primary nav includes **Events** and routes **Opportunities** to `/opportunities`
2. Homepage **City Pulse** appears earlier (before City Trade)
3. New **City destinations** band with eight live destination cards
4. Hero shortcuts include business, opportunities, weekend, submit
5. Mega menu **Contribute** column
6. Catalogue sections: category chips + Submission centre link
7. Opportunities / Calendar / Weekend destination chips
8. Newsroom contribute CTAs
9. My Rustenburg Contribute strip
10. Mobile dock Opportunities

## F. Owner blockers (unchanged)

Paystack, OAuth, offsite backup credentials, real staff assignments, real editorial fill — see `OWNER_LAUNCH_HANDOVER.md`.
