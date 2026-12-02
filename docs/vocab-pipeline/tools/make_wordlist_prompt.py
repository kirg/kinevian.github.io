#!/usr/bin/env python3
"""Write ONE message that asks an agent (Muse, ...) for word lists for SEVERAL levels at once, as a CSV file.

  python3 tools/make_wordlist_prompt.py --lang de --levels 4,5,7,8 --count 250 --out muse/ready/09-wordlist-de-4-5-7-8.txt
  python3 tools/make_wordlist_prompt.py --lang de --levels 4,5 --count 400 --share-with you@example.com --out msg.txt

Words already in lists/<lang>.csv are added to the "do not repeat" part automatically.
The reply is a CSV file (lemma,pos,wl,cefr,theme,hint) that tools/make_batches.py reads directly.
"""
import argparse
import csv
from pathlib import Path

LEVEL = {
    1: ("grade 2, age 7-8", "Pre-A1", "very common everyday words a child meets in first readers"),
    2: ("grade 3, age 8-9", "A1", "everyday words from picture books and simple school texts"),
    3: ("grade 4, age 9-10", "A1-A2", "words from children's books and school that are not yet used confidently"),
    4: ("grade 5, age 10-11", "A2", "richer story and school vocabulary: precise verbs, compound nouns, everyday abstract nouns"),
    5: ("grade 6, age 11-12", "A2-B1", "words from longer texts and subject lessons; more abstract nouns, adjectives with typical endings"),
    6: ("grade 7, age 12-13", "B1", "subject vocabulary, abstract and thinking words, words with prefixes (be-, ver-, ent-, er-)"),
    7: ("grade 8, age 13-14", "B1-B2", "abstract nouns, academic words, formal register starts, nuanced verbs and adjectives"),
    8: ("grades 9-10, age 14-16", "B2", "academic and formal vocabulary, nuanced and figurative words, argument and analysis words"),
    9: ("grades 11-12, age 16-18", "B2-C1", "advanced academic, literary and abstract vocabulary"),
}
LEARNER_LEVEL = {
    1: ("CEFR Pre-A1", "the very first words: greetings, numbers, colours, family, everyday objects"),
    2: ("CEFR A1", "survival vocabulary: food, home, school, hobbies, simple verbs and adjectives"),
    3: ("CEFR A1+", "common everyday words beyond the basics: shopping, town, weather, daily routine"),
    4: ("CEFR A2", "wider everyday vocabulary: travel, health, feelings, plans, opinions in simple form"),
    5: ("CEFR A2+", "words for longer simple texts and conversations: experiences, stories, simple reasons"),
    6: ("CEFR B1", "independent-user vocabulary: work, media, society, abstract ideas in simple form"),
    7: ("CEFR B1+", "more abstract and precise vocabulary, connectors, common idioms"),
    8: ("CEFR B2", "academic and nuanced vocabulary"),
}
LEARNER_THEMES = ("greetings, family, friends, school, home, food, drinks, clothes, body, animals, weather, time, numbers, colours, hobbies, "
                  "sports, travel, town, shopping, health, feelings, nature, technology")
DEFAULT_THEMES = ("school, science, nature, animals, food, feelings, friends, family, sports, travel, technology, media, health, "
                  "environment, history, society, thinking, arts, work, money")
THEME_NATIVE = "Spread the words evenly across these themes within each level."
THEME_LEARNER = ("The themes are only labels: tag each word with the closest one. Never pick a word just to fill a theme, and do not spread the words evenly. "
                 "Choose by usefulness and frequency first: the words that appear in course books, exams and everyday reading at that level. "
                 "No specialist vocabulary (anatomy, chemistry, hunting, obscure crafts) and no rare words. Each level must clearly differ in difficulty: do not put basic words from a lower level into a higher one.")
LATIN_LEVEL = {
    1: ("Latin year 1, first half", "the first lessons of a school course: family, house, school, simple verbs (amo, video, habeo), first adjectives and prepositions"),
    2: ("Latin year 1, second half", "the rest of the first-year core: town, farm, daily life, more verb classes, adverbs, common conjunctions"),
    3: ("Latin year 2, first half", "second-year vocabulary: Roman life, travel, war and the army, people and places, more abstract everyday words"),
    4: ("Latin year 2, second half", "second-year vocabulary: history and myth, nature, feelings, words for simple stories and letters"),
    5: ("Latin year 3, first half", "third-year vocabulary: the state, law and politics, religion, society; first words typical of reading Caesar and Nepos"),
    6: ("Latin year 3, second half", "third-year vocabulary: military and political terms, abstract nouns, verbs of speaking and thinking, common idioms"),
    7: ("Latin year 4, first half", "author reading: Caesar, Cicero and Sallust core vocabulary (res publica, virtus, fortuna, consilium...)"),
    8: ("Latin year 4, second half", "author reading: Ovid, Livy and Pliny, rhetoric, philosophy, poetic words"),
}
LATIN_THEMES = ("family, home, school, town, travel, nature, animals, body, feelings, war, history, politics, law, religion, myth, philosophy, time, numbers, people, abstract")
LANG_NAME = {"en": "English", "de": "German", "fr": "French", "la": "Latin"}

TEMPLATE = """TASK FOR YOU AS AN AGENT. This is plain text work: do not use the web, do not ask me questions, make sensible choices and finish the whole job.

I am building a vocabulary app for children and adults. Create a CSV file named `{fname}` (UTF-8) with vocabulary words for the target below.

Language: {lang} ({langname})
Track: {track}  (native = the learner already speaks the language and wants a richer vocabulary; learner = learning it as a foreign language){base_note}
Themes: {themes}
{theme_rule}

How many words, per level:
{levels_block}

Which words:
- Words a typical person at that level has met in reading or school but does not yet use confidently: not trivial (no "go", "good", "essen"), not far above the level. Each level must differ from the others: higher levels use harder words.
- Useful in many situations. Mix parts of speech in every level: about 50% nouns, 25% verbs, 20% adjectives, 5% others (adverbs, prepositions, conjunctions).
- Dictionary form only (infinitive for verbs, singular for nouns, masculine singular for adjectives). Give nouns WITHOUT an article.
- No proper names, brands, abbreviations, swear words, very regional or old-fashioned words, and nothing violent, scary or adult for the levels up to WL6.
- If a spelling has two unrelated meanings (German "Bank" = bench or bank), write it once and put the meaning to teach in "hint".
- A word must appear only once in the whole file, and never twice with the same part of speech.
{extra}
Do not repeat any word from this list of words I already have ({n_excl} words):
{excluded}

File format: the first line is exactly
lemma,pos,wl,cefr,theme,hint
then one word per line. pos is one of noun, verb, adjective, adverb, preposition, conjunction. wl is the level number (digits only, from the table above). cefr is your estimate (A1-C2). theme is ONE lower-case English word from the themes. hint is usually empty. Put any text containing a comma in "double quotes". Sort the lines by wl.

When the file is written, check it (a small Python script is fine): the header is exact, the number of words per level is as requested, no word is repeated, no lemma starts with an article, every pos is allowed, none of the words I already have appears. Fix every problem you find. Your final chat reply must be short: the number of words per level and where the file is. Do NOT paste the list into the chat. If you can save files to my Google Drive, also save a copy of `{fname}` there AND share that copy (view access) with the email address given on the LAST line of this message.
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lang", required=True, choices=list(LANG_NAME))
    ap.add_argument("--track", default="native", choices=["native", "learner"])
    ap.add_argument("--levels", required=True, help="comma list of WL numbers, e.g. 4,5,7,8")
    ap.add_argument("--count", type=int, default=250, help="words per level")
    ap.add_argument("--themes", default=None, help="comma list; default depends on the track")
    ap.add_argument("--base", default="de", help="learner track: the learners' own language")
    ap.add_argument("--lists", help="word list CSV with words to exclude (default lists/<lang>.csv)")
    ap.add_argument("--share-with", default="<PUT THE EMAIL ADDRESS HERE>")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    levels = [int(x) for x in a.levels.split(",")]
    lp = Path(a.lists or f"lists/{a.lang}.csv")
    excl = []
    if lp.exists():
        excl = [r["lemma"] for r in csv.DictReader(open(lp, encoding="utf-8")) if r.get("lemma")]
    learner = a.track == "learner"
    themes = a.themes or (LATIN_THEMES if a.lang == "la" else LEARNER_THEMES if learner else DEFAULT_THEMES)
    if a.lang == "la":
        block = "\n".join(f"- WL{wl} = {LATIN_LEVEL[wl][0]}: {a.count} words. Typical: {LATIN_LEVEL[wl][1]}." for wl in levels)
    elif learner:
        block = "\n".join(f"- WL{wl} = {LEARNER_LEVEL[wl][0]}: {a.count} words. Typical: {LEARNER_LEVEL[wl][1]}." for wl in levels)
    else:
        block = "\n".join(f"- WL{wl} = {LEVEL[wl][0]} (CEFR about {LEVEL[wl][1]}): {a.count} words. Typical: {LEVEL[wl][2]}." for wl in levels)
    extra = ""
    if learner:
        extra = (f"- The learners speak {LANG_NAME.get(a.base, a.base)} and are learning {LANG_NAME[a.lang]} as a foreign language (like school lessons or a language course). "
                 "Choose the most frequent and most useful words first, the kind of words found in beginner and intermediate course books and exams for that level. "
                 "Include some words that are false friends or cognates for a speaker of the learners' language.\n")
    if a.lang == "la":
        extra = ("- Latin as a school subject for German-speaking pupils (the learners speak German and learn Latin at school). Choose the words that school courses and their authors teach: the standard core vocabulary (Grundwortschatz) of Latin textbooks such as Prima, Felix, Cursus and Lumina, then the words of Caesar, Cicero, Ovid and Livy. Most frequent first.\n"
                 "- Spelling: school orthography, NO macrons, v for the consonant (vir, video), i never j. Nouns in the nominative singular (puella), verbs as the 1st person singular present (amo, deponents in -or: sequor), adjectives as the masculine nominative singular (bonus). Do NOT put the genitive or the principal parts in the lemma. pos is one of noun, verb, adjective, adverb, preposition, conjunction, pronoun. Numbers and pronouns: pos pronoun or adjective.\n"
                 "- Put the genitive in `hint` only for 3rd-declension nouns where it helps to tell two words apart.\n")
    elif a.lang == "de":
        extra = "- For German include some separable verbs (anrufen) and common prepositions, and a few reflexive verbs where natural.\n"
    elif a.lang == "fr":
        extra = "- For French include some reflexive verbs (se souvenir) and common prepositions.\n"
    if a.lang == "la":
        fix = [("- Dictionary form only (infinitive for verbs, singular for nouns, masculine singular for adjectives). Give nouns WITHOUT an article.\n", ""),
               ("- No proper names, brands, abbreviations, swear words, very regional or old-fashioned words, and nothing violent, scary or adult for the levels up to WL6.\n",
                "- No proper names (except a few very common ones if textbooks teach them as words), abbreviations or swear words. School-appropriate: war, politics and religion words are fine when they are standard textbook vocabulary.\n"),
               ("- If a spelling has two unrelated meanings (German \"Bank\" = bench or bank), write it once and put the meaning to teach in \"hint\".\n",
                "- If a Latin spelling has two unrelated meanings (for example liber 'book' and liber 'free', or ora 'coast' and ora), write each as its own row and put the meaning to teach in \"hint\".\n"),
               ('(no "go", "good", "essen")', '(no words a beginner already knows from the previous level)')]
    else:
        fix = []
    fname = f"wordlist-{a.lang}-wl{'-'.join(map(str, levels))}.csv"
    text = TEMPLATE.format(fname=fname, lang=a.lang, langname=LANG_NAME[a.lang], track=a.track, themes=themes, levels_block=block,
                           extra=extra, theme_rule=THEME_LEARNER if learner else THEME_NATIVE, base_note=(f"\nBase language (the learners' own language): {a.base}" if learner else ""), n_excl=len(excl), excluded=", ".join(excl) if excl else "(none yet)")
    for old, new in fix:
        text = text.replace(old, new)
    text += "\nShare with: " + a.share_with + "\n"
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(text, encoding="utf-8")
    print(f"wrote {a.out}: {len(levels)} levels x {a.count} = {len(levels) * a.count} words requested, {len(excl)} words excluded; Muse will create {fname}")


if __name__ == "__main__":
    main()
