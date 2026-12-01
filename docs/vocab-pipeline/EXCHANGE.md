# Muse exchange: how data moves between Muse and Claude

Problem with the first approach: every job was a separate paste, links were refused by Muse (fetched pages are treated as
untrusted), results came back in random order and the user had to relay each file.

## Design

One shared Google Drive folder, **WordWise-Exchange** (created by Muse, shared with Claude's Drive account as editor):

    WordWise-Exchange/
      README.txt            what this folder is
      rules/                RULES.md (card rules) and validate.py, written once, read by every job
      jobs/                 one JSON file per job, written by Claude:  <jobid>.job.json
      results/              one folder per job, written by Muse:       <jobid>.jsonl (or .csv) + <jobid>.done

- **Instructions are stable and live in rules/** (pasted into Muse once). Jobs hold only data: the words, the output name, the level.
- **Claude** writes jobs, polls results/, validates, merges good cards into the app, and writes fix jobs for failed cards.
  The human does nothing between rounds except give Muse one standing prompt.
- **Muse** runs one side chat per job that has no .done marker, using rules/ and the job file.
- Every job has an id (kind-lang-seq, e.g. cards-fr-007). Fix jobs reuse the id with a suffix (-fix1).
- State is derived from the folder (job file exists, .done exists), so order and timing do not matter.
