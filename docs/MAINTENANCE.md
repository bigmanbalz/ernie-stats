# Maintenance and Recovery

## Routine Development

Before making significant changes:

    git status
    npm test

After making changes:

    npm test

Investigate any failure before activating or
committing a new database.

Run an individual validator when investigating
a specific statistical feature.

Detailed test output:

    npm run test:verbose

## Local Archive Generation

From the repository root:

    npm run build:archive

This reads the existing source database,
calculates statistics, validates the results
and activates a local database version.

It does not fetch new Setlist.fm records,
push to GitHub or deploy the website.

## Active Database

Default location:

    ~/.ernie-archive-builds/current.json

Inspect the active version:

    cat ~/.ernie-archive-builds/current.json

The active pointer identifies a complete
version stored in the builds directory.

Do not edit generated statistical files manually.

## Source Preservation

The generator rejects:

- Unexpected removal of previously known shows.
- Erasure of previously populated setlists.

Ordinary source corrections remain permitted.

Partial reductions in song entries are not
automatically rejected because they may represent
legitimate historical corrections.

Legitimate removal of an entire show or setlist
requires a controlled future administrative procedure.

There is currently no ordinary bypass for the
new generator's source preservation safeguard.

## Failed Generation

If generation fails:

1. Read the reported error.
2. Do not manually replace generated files.
3. Confirm the active pointer remains valid.
4. Correct the underlying source or configuration issue.
5. Run the relevant validation suite.
6. Attempt generation again.

A failed generation should leave the previously
activated database available.

## Publication Lock

The generator uses an exclusive lock:

    ~/.ernie-archive-builds/.publication.lock

This prevents simultaneous generation processes
from publishing into the same storage directory.

Normal completion and handled failures release
the lock automatically.

An interrupted process may leave a stale lock.

Inspect the lock:

    cat ~/.ernie-archive-builds/.publication.lock

Check the recorded process identifier using ps.

Never remove a lock while its associated
generation process is still running.

If process ownership or status is uncertain,
seek developer assistance before removing it.

Automatic stale-lock recovery is not implemented.

## Database Recovery

Previous successful database versions are retained.

Regenerating from identical historical inputs
can reproduce a previously generated version.

Before attempting recovery:

- Preserve the current pointer.
- Preserve source data and configuration.
- Verify the desired version's manifest.
- Verify all required file checksums.
- Confirm no publication process is running.

A dedicated administrative restoration command
has not yet been implemented.

Do not manually change the active pointer without
verifying the complete target version.

Source preservation rules may prevent rebuilding
an older archive that lacks newer shows.

## Existing Automatic Updates

The legacy GitHub Actions workflow continues
to update the existing website.

Its current pipeline uses:

    update-band-stats.js
    build-song-report.js

The new statistical generator has not been
connected to this automatic workflow.

The existing update process must remain operational
until the replacement pipeline is validated.

The new publication lock does not coordinate
the separate legacy updater.

## Historical Review

Uncertain musical classifications are retained
in the administrative review queue.

Review statuses include:

- Needs Review
- Awaiting Source Update
- Resolved
- Deferred

Historical review decisions should be persistent.

Source changes can trigger renewed review when
previous decisions no longer match the source.

The future Archive Manager will provide the
administrative interface for this process.

## Security and Deployment

Never commit:

- API keys.
- Authentication secrets.
- Generated private databases.
- Private credentials.
- Unnecessary personal information.

The current repository contains historical
review and configuration files.

Moving or deleting files in a later commit does
not automatically remove them from Git history.

Repository privacy and deployment boundaries
must be addressed before private launch.

Local filesystem separation does not establish
secure remote access.

## Known Limitations and Technical Debt

### Interface Integration

The new statistical engine is not yet connected
to the public or private interfaces.

### Historical Accuracy

Missing setlists and unresolved interpretations
can affect statistical accuracy.

Historical review remains necessary.

### Public Data Schema

Public projection currently removes known
administrative field names.

An explicit allowlisted public schema would
provide stronger long-term protection.

### Publication Durability

The generator uses staging, checksums, locking
and atomic pointer replacement.

Tests cover simulated failures and lock contention.

Actual abrupt process termination, power loss
and every possible filesystem failure have not
been comprehensively tested.

### Storage

Previous generated versions are retained.

An automatic retention and cleanup policy
has not yet been implemented.

### Performance

Some generated collections contain several
megabytes of repeated historical records.

Public integration should use selective loading
and evaluate smaller collection formats.

Do not load the entire generated archive
on every page.

### Runtime

Local development currently uses Node.js 16.

Migration to a supported runtime should be
planned and tested independently.

### Repository Organization

Backend modules currently reside in the root
directory.

A controlled directory reorganization is planned.

Do not combine a large structural refactor
with unrelated statistical rule changes.

### Remaining Musical Decisions

Generic jam naming and candidate pool treatment
require review during Band Tools integration.

Reference display titles should consistently use
the intended canonical identity title.

### Automated Testing

The Phase 3 validation system contains 14
registered suites with 467 expected checks
against the current archive.

Check counts may change as coverage expands.

Passing tests establish tested behavior,
not proof that every possible historical
interpretation is correct.

## Definition of Done

A significant feature is complete when:

- Its intended behavior is documented.
- Its implementation has a clear responsibility.
- Its statistical rules are tested.
- Related features remain compatible.
- Source data is preserved.
- Public and private boundaries are respected.
- Known limitations are documented.
- The last working database remains recoverable.

Update these documents whenever the corresponding
implementation or statistical rules change.
