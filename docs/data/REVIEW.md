# Private review before release

Intake is closed pending [all six decisions](DECISIONS.md). Never request real files in this project's issues, commits or CI logs. Public pull requests expose their contents before merge.

## Review a proposed word

1. Keep proposals out of training and publication. Use `python tools/validate_recording.py --allow-proposed FILE` only for private review. Discard proposals containing names or personal information. Reviewers may also discard unsuitable, duplicate or ambiguous prompts.
2. For a suitable gloss, use the existing [Propose a new sign for the vocabulary](https://github.com/TunasTuna/Signify/issues/new?template=propose-sign.md) template. Share only the public gloss, meaning and linguistic context. Never attach a take or contributor details.
3. ASL-fluent reviewers check meaning, regional variants and whether hands and torso are enough. A word becomes approved only after reviewers add it to [vocabulary.json](vocabulary.json) through a merged PR. The issue and review flag cannot approve it. Keep the human-readable list in sync.
4. The original file remains proposed even after approval. Never rewrite the flag to promote it. Collect a new take under approved terms and apply the full process below. Exclude all proposed files from training.

## Review a standard take

1. A maintainer checks the approved agreement version, license, adult affirmation, withdrawal status and local validator result in private staging. Reject unexpected fields, implausible timing, duplicates or evidence of personal information. A valid JSON file cannot prove consent.
2. An ASL-fluent reviewer watches the landmark replay against the gloss. Look for a complete single sign with a natural start and end, stable sides, visible relevant hands and enough torso context. Accept regional variants when the label is clear. Ask a second fluent reviewer about ambiguity. Reject unresolved cases or missing distinctions such as facial grammar.
3. Record the decision privately against the random ID and file digest. Delete rejected takes and working copies. Never include raw points in review logs.
4. For a withdrawal or error before release, stop the merge, match ID and file digest privately, remove the take from staging, queued releases and derived files, and confirm removal. Recheck consent and the withdrawal queue immediately before publishing approved takes separately.
5. For later reports, flag the affected version, review privately and omit errors from future releases. Previously distributed copies cannot be recalled.
