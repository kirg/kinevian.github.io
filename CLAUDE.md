# Working rules for this repository

## WordWise app (wordwise/)
- Before every commit that changes the app, run `python3 docs/vocab-pipeline/tools/stamp_version.py`. It writes `wordwise/js/version.js` (build number and time, shown in Settings and on Today) and gives the service worker a new cache name.
- The owner wants every finished change published: after the tests pass, push the branch, open a pull request into `main` and merge it, then tell the user it went live (GitHub Pages deploys from `main`).
- Card content rules, validator and the Muse exchange workflow are described in `docs/vocab-pipeline/` (see EXCHANGE.md).

## Pi by Heart (pi/)
- Before every commit that changes the app, run `python3 docs/pi/stamp_version.py` (new build number and service-worker cache name, so installed copies update).
- Tests: `node --test docs/pi/tests/core.test.js` and `NODE_PATH=$(npm root -g) node docs/pi/tests/e2e.js`. Details in `docs/pi/README.md`.
- Publish finished changes the same way as WordWise (push, PR into `main`, merge).
