# Statistical Rules

This document defines the intended statistical
behavior of The Ernie Archive.

Changes to these rules require corresponding
implementation, documentation and regression tests.

## 1. Show Counting

Every documented show counts toward:

- Total shows.
- Chronological show history.
- Touring history.
- Song gaps.
- Location visits.

Shows without available setlists still count.

Show ordering is chronological. Same-day ordering
can be explicitly configured when necessary.

## 2. Setlist Completeness

Complete:
The setlist is treated as fully documented.

Partial:
Known musical entries receive credit, but unknown
portions must not be inferred.

Not Yet Available:
The show exists without documented musical entries.

Incomplete setlists are excluded from statistics
that require a complete performance history.

Partial show opener and closer credit requires
explicit confirmation of the relevant position.

Current completeness defaults are inferred from
available source entries unless overridden.

## 3. Musical Categories

- Original
- Cover
- Jam
- Tease
- Other
- Unresolved

Only eligible full original and cover performances
receive standard song play credit.

Nonmusical entries do not receive song play credit.

Unresolved interpretations remain subject to review.

## 4. Song Identity

Equivalent song titles can share a canonical identity.

Original source spelling and annotations are preserved.

Aliases must be validated before use.

Reprises remain separate identities unless a future
explicit rule changes their treatment.

Related musical identities can be linked without
combining their performance statistics.

## 5. Full Song Plays

The default is one full song play per identity
per show.

A song interrupted and resumed during a show
does not automatically receive another play.

A possible genuine repeat performance is flagged
for review rather than automatically double-counted.

Unfinished and incomplete performances retain
normal play credit when otherwise eligible.

## 6. Split Performances

A split performance is an interrupted song that
resumes through a confirmed musical connection.

Split Performances:
Number of performances containing a confirmed split.

Total Splits:
Number of confirmed interruptions and returns.

A performance with multiple returns can contribute
one split performance and multiple total splits.

Unconfirmed returns are flagged for review.

## 7. Song Gaps

A completed gap counts shows between two
credited full performances.

    completedGap =
        currentShowIndex - previousShowIndex - 1

A current gap counts shows since the most recent
credited full performance.

    currentGap =
        latestShowIndex - lastPlayedShowIndex

A song played at the latest show has a gap of zero.

Missing and partial setlists count toward gaps.

Jam and tease references do not reset full song gaps.

## 8. Bustouts and Monster Gaps

| Classification | Intervening shows |
|---|---|
| Bustout Watch | 40-49 |
| Bustout | 50-99 |
| Monster Watch | 90-99 |
| Monster Gap | 100 or more |

Watch classifications apply to current gaps.
Monster Watch takes precedence over ordinary
Bustout status for current gaps of 90-99.

Completed gaps of 50-99 are standard bustouts.
Completed gaps of 100 or more are monster gaps.

No minimum historical play count is required
to qualify for a completed bustout.

Future interfaces may filter by previous play count.

## 9. Average and Longest Gaps

Average Gap:
Arithmetic mean of completed gaps.

Longest Gap:
Longest completed gap.

Current gaps are tracked separately.

A song with no completed gaps has insufficient
history for an average.

## 10. Overdue Factors

    overdueFactor =
        currentGap / exactHistoricalAverageGap

A factor of 1.0 represents the historical average.

Values above 1.0 indicate a longer-than-average gap.

Values below 1.0 indicate a shorter-than-average gap.

An unavailable or zero average produces no factor.

Local overdue factors use local visits and local
historical averages.

## 11. Statistical Precision

Play counts and show gaps are integers.

Exact averages and overdue factors are retained
for calculations and ranking.

Average gaps are displayed to one decimal place.

Overdue factors are displayed to one decimal place
with a multiplication symbol.

Unavailable values are displayed as a dash.

Display rounding must not change eligibility
or ranking.

## 12. Openers, Closers and Encores

Show Opener:
First eligible musical entry of a show.

Show Closer:
Last eligible musical entry, including the encore.

Set Opener:
First eligible musical entry of a regular set.

Set Closer:
Last eligible musical entry of a regular set.

Encore:
Eligible musical identity appearing in an encore set.

Encore sets are excluded from regular set opener
and closer statistics.

Nonmusical entries are ignored.

Partial setlists receive positional credit only
where the relevant position can be established.

## 13. Debuts

A full song debut is the first credited full
performance of an identity.

Jam and tease debuts are tracked independently.

A previous jam or tease does not prevent a later
full song debut.

Generic unnamed jams do not receive named
musical debut credit.

Public homepage and location debut lists use
full song debuts unless explicitly labeled otherwise.

## 14. Jams and Teases

Standalone and embedded references are tracked
separately while contributing to combined totals.

Named jam references can be associated with
their parent musical identity.

Generic jams remain distinguishable from named jams.

Tease statistics include:

- Teases
- Quotes
- Excerpts
- Fakeouts
- Endings

Each confirmed reference occurrence receives credit.

A reference does not automatically receive full
song play credit or reset a song gap.

Host histories identify which performances
contained embedded references.

Original reference annotations are preserved.

Unverified references are withheld from statistics.

## 15. Pairings

Pairings are directional relationships between
adjacent eligible musical entries in the same set.

A followed by B is distinct from B followed by A.

Transition classifications distinguish:

- Ordinary adjacency
- Stop/start segue
- Jammed-through segue
- Unresolved connection

Confirmed segue statistics include the two
confirmed connected transition categories.

Pairings do not cross set boundaries.

Embedded references are not independent
setlist entries for pairing purposes.

## 16. Sequences and Sandwiches

Recurring sequences contain at least three
consecutive eligible musical entries and must
occur more than once.

A sandwich begins and ends with the same
musical identity through confirmed connections.

Simple sandwiches contain one interior entry.

Extended sandwiches contain multiple interior entries.

Reprises are separate identities and do not
automatically complete a sandwich.

## 17. Location Statistics

Supported location scopes:

- Venue
- City
- State
- Region

Venue identity includes venue name, city and state.

City identity includes city name and state.

Local play counts include credited performances
within the selected location.

Local gaps count visits to that location.

All-time gaps count every documented show.

Local averages use completed local gaps.

Location-specific jam and tease histories include
only occurrences belonging to that location.

## 18. Regions

Regions are manually configured collections of cities.

They may overlap or cross state boundaries.

A show counts only once within an individual region.

A show may belong to multiple different regions.

Regional totals must not be added together
as though regions were mutually exclusive.

New cities are not automatically assigned.

No geographic radius is used to define regions.

## 19. Annual Statistics

Annual statistics use calendar years.

Play counts reflect performances within the year.

Debuts reflect genuine first historical performances,
not merely the first performance of that year.

Completed gaps belong to the year in which
the returning performance occurred.

Current gaps retain their all-time meaning.

Least-played annual rankings include songs
actually played during the selected year.

Previously played but absent songs are tracked
separately.

Missing setlists contribute to touring totals
but not undocumented musical statistics.

## 20. Records and Milestones

Records preserve qualifying ties.

Show and set length records require sufficient
documented setlist completeness.

Missing shows interrupt musical streaks.

Connected runs require confirmed musical connections.

Milestones are calculated at intervals of 25,
with multiples of 100 distinguished as major milestones.

Milestone categories include shows, venue visits,
repertoire debuts and full song plays.

The homepage displays milestones associated
with the latest show only.

## 21. Just for Fun

Keep It Going:
Confirmed segues divided by all pairings.

Don't Stop Now:
Jammed-through segues divided by confirmed segues.

One of a Kind:
Sandwich groups occurring once divided by all
sandwich groups.

Creature of Habit:
Longest qualifying consecutive-show streak.

Home Sweet Home:
Home-market shows divided by total shows.

The Day Job:
Distribution of shows by weekday.

Fresh Material:
True full song debuts at complete shows divided
by the number of complete shows.

Deep Cuts:
Songs played once within the selected period
divided by unique songs played in that period.

Full Circle:
Complete shows beginning and ending with the
same musical identity at distinct entry positions.

Undefined ratios remain unavailable rather than
being represented as zero.

## 22. Historical Uncertainty

All statistics describe the documented archive.

Missing setlists and unresolved classifications
can affect historical accuracy.

The archive must distinguish missing information
from confirmed absence whenever practical.

Historical corrections can legitimately change
counts, gaps, debuts, records and rankings.
