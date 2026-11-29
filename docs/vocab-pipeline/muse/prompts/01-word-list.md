# Word list prompt (for Muse or any chat AI)

Paste one filled-in copy per request. Ask for 80–100 words per request; do several requests per level with different focus themes. Paste each reply into a spreadsheet or a `.csv` file (`lists/de.csv`, one header row only), then use `tools/make_batches.py`. Duplicates across requests are dropped automatically.

Fill in the lines marked `<< >>`. Everything else stays as it is.

---

```
This is a plain text-writing task. Do not use tools, apps, web search or memory, do not ask me questions, and add no commentary before or after the answer.

I am building a vocabulary app for children and adults. Choose <<90>> vocabulary words for this target:

Language: <<de>>          (en = English, de = German, fr = French)
Track: <<native>>         (native = the learner already speaks the language and wants a richer vocabulary; learner = learning it as a foreign language)
Level: <<WL4>>
Focus themes: <<food, feelings, nature>>      (spread the words evenly across these themes)
Already chosen, do not repeat: <<none>>        (or paste a short comma-separated list)

Level scale (WL = WordWise level):
  Native track:  WL1 grade 2 (age 7-8), WL2 grade 3, WL3 grade 4, WL4 grade 5, WL5 grade 6, WL6 grade 7, WL7 grade 8, WL8 grades 9-10, WL9 grades 11-12, WL10+ adult
  Learner track: WL1 Pre-A1, WL2 A1, WL3 A1+, WL4 A2, WL5 A2+, WL6 B1, WL7 B1+, WL8 B2, WL9 B2+, WL10 C1

Which words:
- Words a typical person at this level has met in reading or school but does not yet use confidently: not trivial (no "go", "good", "essen"), not far above the level.
- Useful in many situations. Mix parts of speech: about 50% nouns, 25% verbs, 20% adjectives, 5% others (adverbs, prepositions).
- Dictionary form only (infinitive for verbs, singular for nouns, masculine singular for adjectives). Give nouns WITHOUT an article.
- No proper names, brands, abbreviations, swear words, very regional or very old-fashioned words, and nothing violent, scary or adult for levels up to WL6.
- If a spelling has two unrelated meanings (German "Bank" = bench or bank), write it once and put the meaning to teach in "hint".
- For German, include a few separable verbs (anrufen) and common prepositions; for French, a few reflexive verbs (se souvenir).

Reply with only one ```csv code block. First line exactly:
lemma,pos,wl,cefr,theme,hint
Then one word per line: pos is one of noun, verb, adjective, adverb, preposition, conjunction; wl is the number from the level above (digits only); cefr is your estimate (A1-C2); theme is ONE lower-case English word from the focus themes; hint is usually empty. Put text containing a comma in "double quotes".
```
