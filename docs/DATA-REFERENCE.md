# Database and File Reference

## Source and Configuration Files

Files in database/ are inputs or intermediate
outputs used by the archive.

| File | Purpose |
|---|---|
| ernie-data.json | Original Setlist.fm show records |
| archive-overrides.json | Classification and archive-specific corrections |
| reference-overrides.json | Musical reference corrections |
| review-decisions.json | Persistent administrative review decisions |
| reference-review-bindings.json | Reference review associations |
| reference-seeds.json | Musical reference recognition data |
| reference-vocabulary.json | Reference classification vocabulary |
| regions.json | Configured geographic regions |
| home-market.json | Home-market city definitions |
| song-bank-settings.json | Band Tools eligibility settings |
| musical-events.json | Generated classified musical archive |
| song-identities.json | Generated musical identity registry |
| review-queue.json | Generated musical review queue |

Consult the corresponding builder and validator
before changing any configuration schema.

Generated intermediate files should not be edited
manually to correct historical information.

## Original Source Structure

The source database contains Setlist.fm show records.

Important source fields:

- id: Stable source show identifier.
- eventDate: Date in DD-MM-YYYY format.
- versionId: Source record version.
- lastUpdated: Source update timestamp.
- venue: Venue and geographic information.
- sets.set: Ordered collection of sets.
- sets.set[].song: Ordered musical entries.
- info: Original annotations.
- url: Original source page.

Source dates must be converted before chronological
sorting. Do not sort DD-MM-YYYY strings directly.

## Classified Show Records

Important fields:

| Field | Meaning |
|---|---|
| showId | Stable show identifier |
| showIndex | Zero-based chronological position |
| eventDate | Original source date |
| chronologicalDate | YYYY-MM-DD date |
| sourceUrl | Original setlist link |
| sourceInfo | Original show annotation |
| venue | Venue and geographic information |
| completeness | Documentation status and eligibility |
| sets | Ordered classified sets |

Each classified set contains ordered entries and
an encore indicator.

Show indices can change when historical shows are
added. Use showId for permanent links.

## Classified Musical Entries

| Field | Meaning |
|---|---|
| entryId | Entry identifier within the classified archive |
| identityKey | Associated musical identity |
| title | Interpreted musical title |
| sourceTitle | Original source title |
| sourceInfo | Original entry annotation |
| category | Original, cover, jam, tease, other or unresolved |
| subtype | More specific musical classification |
| parentIdentityKey | Related parent musical identity |
| coverArtist | Associated cover artist |
| guestArtist | Associated guest artist |
| unfinished | Unfinished performance indicator |
| incomplete | Incomplete performance indicator |
| transition | Connection to the next musical entry |
| eligibility | Statistical eligibility flags |
| references | Confirmed embedded musical references |
| notes | Associated musical notes |

Internal classification records additionally contain
diagnostic fields that are removed from public output.

Entry identifiers may change following source edits.
Do not assume an entry identifier is permanent across
every historical correction.

## Musical Identity Records

Identity records associate equivalent musical titles
and their historical relationships.

Important fields include:

- identityKey
- title
- sourceTitles
- categories
- coverArtists
- occurrenceTypes
- hasFullPerformance

Related musical identities do not necessarily share
full performance credit.

## Statistical Record Conventions

| Field | Meaning |
|---|---|
| playCount | Credited full performances |
| segmentCount | Number of full performance segments |
| currentGap | Shows since last credited performance |
| previousGap | Most recent completed gap |
| averageGap | Rounded historical average gap |
| averageGapExact | Unrounded historical average |
| longestGap | Longest completed gap |
| overdueFactor | Current gap divided by exact average |
| localCurrentGap | Location visits since last local play |
| localAverageGapExact | Exact average of completed local gaps |
| allShowsSincePlayedHere | All shows since the last local play |
| jamCount | Credited jam occurrences |
| teaseCount | Credited tease occurrences |
| showIds | Associated show identifiers |

A null statistical value indicates unavailable or
inapplicable information, not necessarily zero.

## Generated Database Storage

Default storage directory:

    ~/.ernie-archive-builds/

Structure:

    current.json
    builds/
        <buildId>/
            build-manifest.json
            public/
            private/

The current.json file identifies the active version.

Previous successfully generated versions are retained.

Generated databases must remain outside the repository.

## Generated File Format

Public files use a common wrapper:

    {
        schemaVersion,
        archiveBuildId,
        data
    }

Private files additionally contain privateBuildId.

The combined build manifest records file paths,
byte sizes, checksums and archive identifiers.

Build identifiers are content-derived identifiers,
not timestamps.

## Public Collections

| Path | Contents |
|---|---|
| manifest.json | Public collection inventory |
| shows.json | Classified show histories |
| identities.json | Musical identity registry |
| statistics/performances.json | Full song performances |
| statistics/gaps.json | Gap and bustout histories |
| statistics/positions.json | Positional statistics and debuts |
| statistics/references.json | Jam and tease histories |
| statistics/pairings.json | Directional pairings |
| statistics/sequences.json | Sequences and sandwiches |
| statistics/records.json | Records, streaks and milestones |
| statistics/fun.json | Just for Fun statistics |
| annual/index.json | Annual collection index |
| annual/<year>.json | Individual annual statistics |
| locations/index.json | Location collection index |
| locations/summary.json | Location summary |
| locations/<scope>/ | Individual location histories |
| location-references/index.json | Location reference index |
| location-references/<scope>/ | Local jam and tease histories |

Location filenames are derived from location keys.

Consumers should use the collection indexes rather
than constructing location filenames independently.

## Private Collections

| Path | Contents |
|---|---|
| manifest.json | Private collection inventory |
| settings.json | Active Band Tools settings |
| band-tools/overall-rotation.json | Overall Song Bank |
| band-tools/location-rotation/ | Location Song Bank |
| band-tools/on-the-table.json | Available musical entries |
| band-tools/button.json | Random-selection pools |
| manager/reviews.json | Combined review queue |
| manager/diagnostics.json | Internal musical diagnostics |
| manager/configuration.json | Region and home-market configuration |

Private collections must not be deployed alongside
public website assets.

## Legacy Files

The existing website and automatic update pipeline
continue to use their original data files.

Important legacy components include:

- update-band-stats.js
- build-song-report.js
- site/index.html
- site/app.js
- site/style.css
- site/ernie-data.json
- site/Songs.csv
- reports/Songs.csv

Legacy statistical rules may differ from the new
statistical engine.

Do not treat legacy reports as the authoritative
definition of the new archive's statistical rules.

## Schema Maintenance

This reference describes the principal fields and
collections, not a complete formal JSON schema.

The implementation and regression tests remain the
authoritative reference for individual field shapes.

Formal public schemas and compatibility policies
should be established before public integration.
