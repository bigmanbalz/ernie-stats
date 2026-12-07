# Configuration and Band Tools Rules

## Configuration Principles

Configuration should remain separate from statistical
calculations and interface presentation.

Permanent settings require validation before use.

Future Band Tools interfaces will support temporary
session settings without changing permanent defaults.

The Archive Manager will eventually provide controlled
editing, previews and restoration of permanent settings.

These management interfaces are not implemented yet.

## Song Bank Settings

File:

    database/song-bank-settings.json

Current schema version: 1.

### Overall Rotation Defaults

| Setting | Default |
|---|---:|
| recentExclusion | 5 |
| rotationWindow | 20 |
| fallingOutMinimum | 2 |
| longLostMinimum | 10 |
| overdueMinimum | 5 |
| forgottenMinimum | 2 |

Overall rotation uses full original and cover
performances.

Originals and covers are presented separately.

### Overall Rotation Lists

Most Played Not Recently Played:
Songs absent from the last 5 shows.
Rank by all-time play count.

Recently Falling Out:
Songs played at least twice during shows 6-20
but absent from the last 5 shows.
Rank by plays in that earlier window.

Most Played in Recent Shows:
Songs played during the last 20 shows.
Rank by plays within that window.

Long Lost Regulars:
Songs played at least 10 times historically
and absent from the last 20 shows.
Rank by current gap.

Overdue for a Return:
Songs played at least 5 times historically,
absent from the last 5 shows, and beyond
their historical average gap.
Rank by exact overdue factor.

Forgotten Gems:
Songs played 2-9 times historically and
absent from the last 20 shows.
Rank by current gap.

These numbers describe the current defaults.
The engine uses configured values.

### Location Rotation Defaults

| Setting | Default |
|---|---:|
| recentExclusion | 2 |
| rotationWindow | 10 |
| fallingOutMinimum | 2 |
| neverPlayedMinimum | 10 |
| overdueMinimum | 3 |
| freshMinimum | 2 |
| fallingOutMinimumVisits | 5 |

Location rotation supports venues, cities,
states and configured regions.

### Location Rotation Lists

Always Played Here:
Songs previously played at the location but
absent from its last 2 visits.
Rank by number of local shows played.

Recently Falling Out:
Songs played at least twice during visits 3-10
but absent from the last 2 visits.
Requires sufficient local visit history.
Rank by plays in the earlier visit window.

Fresh for Here:
Songs never played at the location but played
at least twice during the last 20 shows overall.
Rank by recent overall play count.

Regulars We've Never Played Here:
Songs played at least 10 times overall but
never played at the selected location.
Rank by all-time play count.

Overdue for a Return:
Songs played at least 3 times locally,
absent from the last 2 local visits, and
beyond their historical local average gap.
Rank by exact local overdue factor.

Only Played Here Once:
Songs with exactly one credited local play.

Ranking score:

    allShowsSincePlayedHere * allTimePlays

This ranking score is not intended for display.
Display the overall overdue factor instead.

Fresh for Here and Regulars We've Never Played Here
may legitimately contain overlapping results.

### Rotation Display Rules

Display overall overdue factors on overall lists
except Most Played in Recent Shows.

Display local overdue factors where applicable
on location lists.

Only Played Here Once uses the overall factor.

Unavailable factors display as a dash.

Display factors to one decimal place with a
multiplication symbol.

Ranking uses unrounded values.

## On the Table

Current defaults:

| Setting | Default |
|---|---:|
| minimumOccurrences | 2 |
| recentExclusion | 2 |
| minimumPositionAppearances | 2 |

Lists:

- All Available Entries
- Available Set Openers
- Available Show Closers

Eligibility requires sufficient historical
occurrences and absence from the recent window.

Positional lists additionally require sufficient
appearances in the relevant position.

Entries are grouped into originals, covers,
jams, teases and other eligible entries.

Other entries are excluded from positional lists.

Recent exclusion is evaluated across categories
for the same musical identity.

## The Button

Current defaults:

| Setting | Default |
|---|---:|
| minimumPlays | 5 |
| recentExclusion | 2 |
| minimumPositionAppearances | 3 |

Candidate pools:

- Originals
- Covers
- Set Openers
- Show Closers

Candidates must satisfy minimum occurrence and
recent exclusion requirements.

Positional candidates must also satisfy the
minimum position appearance requirement.

Candidates are deduplicated within each pool.

Each eligible candidate has equal probability
of selection within its pool.

Repeated selections are currently permitted.

An empty candidate pool returns no selection.

The current implementation allows eligible
generic jams in the Originals pool.

Generic jam naming and positional eligibility
should be reviewed during Band Tools integration.

## Display Settings

Current default:

    initialResultsPerCategory: 5

This controls the intended initial number of
results displayed in each Song Bank category.

The future interface will provide expansion
controls for additional results.

## Configuration Validation

Primary validator:

    validate-song-bank-settings.js

Settings must use valid positive integer values.

Recent exclusion windows must be smaller than
their corresponding rotation windows.

Falling-out requirements must fit within the
available historical window.

Overdue eligibility requires sufficient
historical performances.

Invalid settings must not activate a new database.

Changing private Song Bank or Button settings
must not change public historical statistics.

## Geographic Regions

File:

    database/regions.json

Regions are manually configured collections
of city and state pairs.

Example:

    {
        "schemaVersion": 1,
        "regions": [
            {
                "id": "example-region",
                "name": "Example Region",
                "cities": [
                    ["Example City", "NY"]
                ]
            }
        ]
    }

This example is illustrative, not an active region.

Region identifiers and names must be unique.

Cities may belong to multiple regions.

Unknown cities produce configuration warnings.

No regions have been permanently assigned
at the Phase 3 checkpoint.

## Home Market

File:

    database/home-market.json

The home market is defined separately from regions.

It supplies the Home Sweet Home statistic.

New cities should be reviewed for home-market
membership rather than automatically included.

## Historical Corrections

Relevant files:

- database/archive-overrides.json
- database/reference-overrides.json
- database/review-decisions.json

Correct factual source errors on Setlist.fm
whenever practical.

Use archive configuration for interpretations,
identity relationships and archive-specific
enhancements.

Review decisions must survive ordinary updates.

Conflicting source changes may require renewed
administrative review.

Some correction types are reserved for future
Archive Manager implementation.

Do not assume every configuration field already
supports unrestricted manual editing.

## Future Interface Requirements

Every Band Tools list should include an explanation
of its eligibility and ranking rules.

Explanations must reflect active settings,
including temporary session adjustments.

Permanent settings changes should provide:

- Clear descriptions.
- Affected list identification.
- Candidate count previews.
- Validation before saving.
- Configuration history.
- Restoration of previous settings.

These are future interface requirements,
not completed Phase 3 features.
