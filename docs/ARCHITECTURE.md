# System Architecture

## Design Principles

The Ernie Archive uses a shared statistical backend
for both the Public Archive and private Band Tools.

The interfaces should consume calculated statistics,
not independently recreate statistical calculations.

## Data Flow

    Setlist.fm
        |
    Raw Source Database
        |
    Musical Classification
        |
    Song Identity Resolution
        |
    Statistical Engines
        |
    Unified Statistical Database
        |
        +-- Public Data Projection
        |       |
        |   Public Archive
        |
        +-- Private Data
                |
            Band Tools
            Archive Manager

## Source Layer

The original Setlist.fm records are preserved in
database/ernie-data.json.

Source corrections should normally be made on
Setlist.fm. Archive-specific interpretations and
enhancements belong in separate configuration files.

Generated statistics must never overwrite source data.

## Musical Classification Layer

Primary entry point:

    build-musical-data.js

Responsibilities:

- Chronological show ordering.
- Setlist completeness classification.
- Musical entry classification.
- Song identity resolution.
- Embedded musical reference extraction.
- Transition interpretation.
- Review queue generation.
- Preservation of original annotations.

Uncertain interpretations are flagged for review.
Unverified musical references do not receive credit.

## Statistical Layer

Each statistical module has a defined responsibility.

| Module | Responsibility |
|---|---|
| build-performance-statistics.js | Full song performances and splits |
| build-gap-statistics.js | Play gaps and bustouts |
| build-position-statistics.js | Openers, closers, encores and debuts |
| build-reference-statistics.js | Jams and teases |
| build-pairing-statistics.js | Directional song pairings |
| build-sequence-statistics.js | Recurring sequences and sandwiches |
| build-location-statistics.js | Venue, city and state histories |
| build-region-statistics.js | Configurable regional histories |
| build-location-reference-statistics.js | Location-specific jams and teases |
| build-annual-statistics.js | Calendar-year statistics |
| build-record-statistics.js | Records, streaks and milestones |
| build-fun-statistics.js | Derived entertainment statistics |
| build-statistical-reviews.js | Combined administrative review queue |

## Band Tools Layer

| Module | Responsibility |
|---|---|
| build-overall-rotation.js | Overall song rotation |
| build-location-rotation.js | Location-specific rotation |
| build-on-the-table.js | Available musical entries |
| build-button-statistics.js | Random-selection candidate pools |
| validate-song-bank-settings.js | Configuration validation |

Band Tools consume shared statistical results.

Changing private selection settings must not alter
public historical statistics.

## Unified Build

Primary entry point:

    build-statistical-data.js

This module coordinates the statistical engines,
validates relationships between their results,
and assembles public and private collections.

Identical inputs should produce identical results.

The build uses separate identifiers for:

- Public archive content.
- Private archive content.
- Combined database version.

Private-only settings changes should not change
the public archive identifier.

## Public Data Boundary

    project-public-data.js

The public projection removes internal administrative
fields from nested statistical records.

Original musical annotations remain available.

Review decisions, withheld references, diagnostic
records and private Band Tools are not intended
for public distribution.

The projection is currently based on prohibited
field names. A formal allowlisted public schema
is recommended before launch.

## Publication Layer

    generate-statistical-database.js
    protect-database-publication.js

Generated versions are stored outside the repository.

Publication includes:

- Source preservation checks.
- Exclusive publication locking.
- Temporary staging.
- File integrity verification.
- Public data boundary validation.
- Versioned database storage.
- Atomic replacement of the active version pointer.

Failed generation must not replace the last
successfully activated database.

## Validation Layer

    run-validation-suite.js

Validation suites run in separate Node processes.

Standard commands:

    npm test
    npm run test:core
    npm run test:integration
    npm run test:verbose

Tests cover individual statistical rules, relationships
between engines, simulated archive changes and
publication safeguards.

## Interface Integration

The existing website remains a legacy implementation.

Future interfaces should:

- Load only the collections required by each page.
- Avoid duplicating statistical calculations.
- Preserve filters and navigation state.
- Clearly distinguish missing and partial setlists.
- Support mobile devices and accessible controls.
- Use stable identifiers when linking records.

The new public and private interfaces have not yet
been connected to the generated database.

## Security Boundary

Local public/private output separation is not
an authentication system.

Private hosting, access control, repository privacy
and deployment permissions require separate work.

The existing public repository contains historical
development files that require a privacy review.

## Future Organization

Backend modules currently remain in the repository root.

A future directory reorganization should separate
classification, statistics, publication and tests.

That refactor should be performed independently,
with complete regression testing before and after.
