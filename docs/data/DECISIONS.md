# Decisions before public collection

Collection is closed. All six decisions need explicit approval. Update the named source, review tests and regenerate synthetic examples when changing the policy. Never silently relicense earlier takes.

- [ ] **TODO 1 · Dataset license — PENDING.** Choose CC0-1.0 or CC-BY-4.0 and agree how to credit pseudonyms. The placeholder lives in `sequence.schema.json` under consent → license_id → const. The MIT code license is separate.
- [ ] **TODO 2 · Consent — DRAFT.** Review [the text](CONSENT_DRAFT.md) with ASL-fluent and Deaf advisors. Approve accessible wording and bump consent → text_version → const with each revision.
- [ ] **TODO 3 · Age — DECISION NEEDED.** Review the proposed adults-only threshold in the consent file. Never collect birth dates or identity documents here.
- [ ] **TODO 4 · Vocabulary — PROPOSAL.** Have ASL-fluent reviewers approve, replace or disambiguate [the glosses](vocabulary.json).
- [ ] **TODO 5 · Contact — PENDING.** Replace [INSERT PRIVATE CONDUCT AND WITHDRAWAL CONTACT] here with a monitored private channel. Test it before opening intake.
- [ ] **TODO 6 · Destination — PENDING.** Choose a separate dataset repository or Hugging Face dataset and arrange private staging before publication. Replace [INSERT PRIVATE SUBMISSION INSTRUCTIONS] in [the submission note](SUBMISSION.md). No destination has been created.
