# Business pilot playbook

## Use case: controlled document handoff

**Buyer hypothesis:** operations, legal, or compliance teams that already store files elsewhere need a quick way to check whether the received copy matches the baseline and whether the current version has been reviewed. FolioMark complements the existing file store; it does not replace it.

**Pilot format:** one operator, one participating team, one machine, fictional or explicitly approved files. The operator controls the local workspace and exports; the document owner nominates the baseline; an independent observer records outcomes. The application does not authenticate these roles.

| Stage | Operator action | Acceptance evidence |
| --- | --- | --- |
| Establish baseline | Register a known sample or team-approved file | Correct owning team and classification; original remains in existing storage |
| Confirm handoff | Compare identical, renamed, and changed copies | Same bytes match regardless of name; changed bytes do not |
| Control revision | Register revised bytes against the existing record | New version appears and returns to the review queue |
| Review | Add a clear note after completing the team’s checks | Current version moves to reviewed; note and time appear in the version record |
| Close out | Export inventory and activity to an approved destination | Export contains expected entries, no document bodies, and no sample/real data mixing |

## Suggested success measures (targets, not measured results)

- Compare 5 known matches and 5 known mismatches; expected outcome: all ten are correctly classified.
- Measure time from receiving the file to a documented comparison; target median under 2 minutes for repeated trials after onboarding.
- Complete 3 version-and-review handoffs; expected outcome: all 3 revisions return to the queue and have a recorded review note before release.
- Interview the operator: what was easier than the current process? What remained manual? Would it replace a current checklist step?

## Stop and decide

End the pilot if it needs a shared login, public deployment, e-signatures, evidentiary timestamps, or storage of confidential files. Record the current workflow, trial results and unresolved risks before funding the next stage. Next-stage candidates: authenticated reviewers, scoped permissions, organization-level separation, storage and retention rules, stronger integrity and provenance requirements, and independent testing. No pricing or ROI is claimed here; compare measured trial time with the existing process first.
