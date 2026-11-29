# WordWise content format (built to be extended)

The data is stored so that **new kinds of metadata can be added later without regenerating or breaking anything that exists.** Four kinds of files, each with one job:

| File | Written by | What it holds |
|---|---|---|
| `lists/<lang>.csv` | you / AI | The words to teach (input) |
| `content/<lang>.jsonl` | AI, checked by `tools/validate.py` | **Core cards**, schema `wordwise.card/1`: meaning, grammar, examples, translations, word story, tips, test material |
| `layers/<name>.layer.json` + `layer-data/<name>/<lang>.jsonl` | AI, checked by `tools/layers.py` | **Layers**: extra metadata added later, one spec per kind, rows joined to cards by `id` |
| `pack/<lang>.jsonl` + `pack/manifest.json` | `tools/layers.py pack` | What the app actually loads: cards with every layer merged into `ext` |

## The rules that keep it extensible

1. **Stable IDs.** `id = <lang>:<lemma lower-case, spaces as _>:<pos>`, e.g. `de:apfel:noun`. Never change an id. Two different words spelled alike get a suffix: `de:bank:noun~bench`, `de:bank:noun~money`. Everything else (layers, progress data, flashcard history) refers to words by id, so ids are the glue.
2. **Additive only.** In `wordwise.card/1` fields are never removed, renamed or given a new meaning. New information goes in a **layer** (preferred), in an `x_` field on the card, or in `ext`. If a breaking change is ever unavoidable it becomes `wordwise.card/2`, with a migration script, and packs can carry both for a while.
3. **Readers ignore what they don't know.** The app must skip unknown card fields, unknown `ext` keys and unknown layers, and use `manifest.json` to see which layers and versions exist. An old app keeps working with a newer pack.
4. **Layers are independent and versioned.** Each layer has its own `version`. Fixing or improving one layer never touches the others or the core cards. Adding a layer later = one new prompt run over the existing word list.
5. **Provenance is kept** (`meta.by`, `meta.at`, `meta.src` on layer rows, `source` on cards) so you can tell what was written by which tool and redo a weak batch. It is left out of the packs the app downloads.

## German spelling (Swiss ss or standard ß)
Cards are always stored in standard German spelling with **ß**. The app can show Swiss spelling by replacing every ß with ss when displaying text (a lossless one-way change), and accepts both spellings when checking typed answers. This is why the checker rejects Swiss "ss" in the data: converting ss back to ß is not possible without errors (Fluss vs Fuß). Do not generate Swiss text with the AI unless you never want the ß version.

## Core card (`wordwise.card/1`)
Defined field by field in `prompts/00-setup-card-writer.md` (section 3), checked by `tools/validate.py`. Required: `id, lang, lemma, pos, wl, cefr, themes, syllables, ipa, grammar, senses, etymology, family, synonyms, antonyms, collocations, bridges, mnemonics, watch_out, distractors, cloze, image_prompt, flags`. Optional: `schema, ext, meta, review, source, emoji`, and anything starting with `x_`.

Example of an experiment that needs no spec at all: add `"x_difficulty_note": "…"` to a few cards; every tool and the app will carry it along.

## Layers
A layer spec is a small JSON file:

```json
{
  "layer": "usage",
  "version": 1,
  "description": "One sentence: what this metadata is and why the app wants it.",
  "applies_to": {"min_wl": 1, "max_wl": 6, "pos": ["noun"], "lang": ["de"]},
  "instructions": "Rules for the AI that are specific to this layer.",
  "fields": {
    "register": {"type": "string", "required": true, "enum": ["formal", "neutral", "informal"],
                 "description": "How formal the word sounds."}
  }
}
```
Field types: `string` (`enum`, `max_words`, `marked`: `"one"`/`"some"` = target word in `[[ ]]`), `integer`/`number` (`min`, `max`), `boolean`, `string[]` (`min_items`, `max_items`, `item_max_words`, `enum`), `object`, `object[]`, `translations` (keys `en`/`de`/`fr`, the card's own language left out). Any field may be `nullable` or `"required": false`.

**Add a new kind of metadata later (about 10 minutes plus the AI run):**
```bash
cp layers/_template.layer.json layers/pronunciation.layer.json      # edit it (or ask Claude to write the spec)
python3 tools/layers.py prompt layers/pronunciation.layer.json --cards content/de.jsonl content/en.jsonl content/fr.jsonl --out batches/pronunciation --size 15
#   paste each batches/pronunciation/*.txt into Muse; save replies as drafts/pronunciation/<same name>.muse.jsonl
python3 tools/layers.py check layers/pronunciation.layer.json drafts/pronunciation/de-pronunciation-001.muse.jsonl \
        --cards content/de.jsonl --merge layer-data --by muse --fix-prompt
python3 tools/layers.py pack          # rebuild pack/, the app picks the new layer up from manifest.json
```
Ready-made specs: `layers/story.layer.json` (tiny story + question + translations, kid levels) and `layers/usage.layer.json` (register, frequency, regional notes, common mistakes). Samples of valid replies are in `samples/`.

Ideas for later layers: `audio` (file names per word), `image` (picture file + alt text), `curriculum` (school-year tags), `pronunciation` (kid-friendly respelling), `quiz_extra` (riddles, odd-one-out sets), `culture` (a fun fact), `cognate_graph` (links between related words across the three languages), `handwriting`, `difficulty_by_age`.

## Pack (what the app loads)
- `pack/manifest.json`: `{"schema":"wordwise.pack/1","built":…,"languages":{"de":{"cards":1500,"bytes":…,"bytes_gzip":…,"layers":{"story":{"v":1,"count":900},…}}}}`.
- `pack/<lang>.jsonl`: one card per line, `schema`, and `ext`: `{"story": {...}, "usage": {...}}`. Cards flagged `needs-fix` are left out.

## What the app should do with it (instructions for the coding step)
1. Fetch `manifest.json`; for each language the learner uses, fetch `<lang>.jsonl` (cache it; compare `built` to refresh).
2. Parse line by line, store each card in IndexedDB keyed by `id`. Keep unknown fields and `ext` keys as they are.
3. Use known layers only when `ext[layer]` exists for the card and the layer's `v` is one the app understands; otherwise act as if the layer is absent.
4. Progress data refers to cards by `id` only, so content can be regenerated or extended at any time.
