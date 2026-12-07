const assert = require('assert');

const { shows } =
    require('./database/musical-events.json');

const { buildPerformanceStatistics } =
    require('./build-performance-statistics');

const { buildGapStatistics } =
    require('./build-gap-statistics');

const { buildPositionStatistics } =
    require('./build-position-statistics');

const { buildReferenceStatistics } =
    require('./build-reference-statistics');

const { buildPairingStatistics } =
    require('./build-pairing-statistics');

const { buildSequenceStatistics } =
    require('./build-sequence-statistics');

const { buildAnnualStatistics } =
    require('./build-annual-statistics');

const { getLocationKeys } =
    require('./build-location-statistics');

const performances = buildPerformanceStatistics(shows);
const gaps = buildGapStatistics(shows, performances);
const positions = buildPositionStatistics(shows, gaps);
const references = buildReferenceStatistics(shows);
const pairings = buildPairingStatistics(shows);
const sequences = buildSequenceStatistics(shows, pairings);

const stats = {
    performances,
    gaps,
    positions,
    references,
    pairings,
    sequences
};

const result = buildAnnualStatistics(shows, stats);
const years = result.years;

const sourceById = new Map(
    shows.map(s => [s.showId, s])
);

const globalSongs = new Map(
    gaps.songs.map(s => [s.identityKey, s])
);

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        passed++;
        console.log('PASS | ' + name);
    } catch (error) {
        failed++;
        console.log('FAIL | ' + name);
        console.log(error.message);
    }
}

function sum(field) {
    return years.reduce(
        (n, y) => n + y.summary[field], 0
    );
}

console.log('\n=== ANNUAL TOTAL RECONCILIATION ===');

const totals = {
    shows: shows.length,
    totalPlays: performances.summary.playCount,
    fullDebuts: gaps.performanceGaps.filter(
        g => g.debut
    ).length,
    jamDebuts: references.summary.jamDebuts,
    teaseDebuts: references.summary.teaseDebuts,
    bustouts: gaps.bustouts.length,
    monsterGaps: gaps.summary.monsterGaps,
    jams: references.summary.totalJams,
    teases: references.summary.totalTeases,
    splitPerformances:
        performances.summary.splitPerformances,
    totalSplits: performances.summary.totalSplits,
    sandwiches: sequences.summary.totalSandwiches,
    pairings: pairings.summary.totalPairings,
    segues: pairings.summary.totalSegues,
    jammedThroughSegues:
        pairings.summary.jammedThroughSegues
};

for (const [field, expected] of Object.entries(totals)) {
    test(field + ' reconcile', () => {
        assert.strictEqual(sum(field), expected);
    });
}

console.log('\n=== ANNUAL SHOW INTEGRITY ===');

test('Every show assigned to exactly one year', () => {
    const ids = years.flatMap(y => y.showIds);

    assert.strictEqual(ids.length, shows.length);
    assert.strictEqual(
        new Set(ids).size, shows.length
    );
});

test('Shows assigned to correct calendar year', () => {
    for (const y of years) {
        for (const id of y.showIds) {
            assert.strictEqual(
                sourceById.get(id)
                    .chronologicalDate.slice(0, 4),
                y.year
            );
        }
    }
});

test('Years remain chronological', () => {
    for (let i = 1; i < years.length; i++) {
        assert(years[i].year > years[i - 1].year);
    }
});

test('Completeness totals reconcile within each year', () => {
    for (const y of years) {
        const s = y.summary;

        assert.strictEqual(
            s.completeShows +
            s.partialShows +
            s.missingShows,
            s.shows
        );
    }
});

console.log('\n=== SONG AND GAP INTEGRITY ===');

test('Annual song histories contain only selected year', () => {
    for (const y of years) {
        const ids = new Set(y.showIds);

        for (const song of y.songs) {
            assert(song.history.every(
                p => ids.has(p.showId)
            ));

            assert.strictEqual(
                song.playCount,
                song.history.reduce(
                    (n, p) => n + p.playCount, 0
                )
            );
        }
    }
});

test('Annual song lists exclude unplayed songs', () => {
    for (const y of years) {
        assert(y.songs.every(
            s => s.playCount > 0
        ));
    }
});

test('Annual rankings ordered by play count', () => {
    for (const y of years) {
        for (let i = 1; i < y.songs.length; i++) {
            assert(
                y.songs[i - 1].playCount >=
                y.songs[i].playCount
            );
        }
    }
});

test('Current gaps retain all-time context', () => {
    for (const y of years) {
        for (const s of y.songs) {
            assert.strictEqual(
                s.allTimeCurrentGap,
                globalSongs.get(s.identityKey)
                    .currentGap
            );

            assert.strictEqual(
                s.allTimePlayCount,
                globalSongs.get(s.identityKey)
                    .playCount
            );
        }
    }
});

test('Full debuts occur only once across all years', () => {
    const debuts = years.flatMap(y => y.fullDebuts);

    assert.strictEqual(
        new Set(debuts.map(
            d => d.identityKey
        )).size,
        debuts.length
    );

    for (const d of debuts) {
        assert.strictEqual(
            d.showId,
            globalSongs.get(d.identityKey)
                .firstShowId
        );
    }
});

test('Reference debuts remain true historical debuts', () => {
    const debuts = years.flatMap(
        y => y.referenceDebuts
    );

    const keys = debuts.map(d =>
        JSON.stringify([
            d.identityKey, d.group
        ])
    );

    assert.strictEqual(
        new Set(keys).size, keys.length
    );

    assert(debuts.every(
        d => d.debut && !d.generic
    ));
});

test('Cross-year completed gaps retain original values', () => {
    const expected = new Map(
        gaps.completedGaps.map(g => [
            g.performanceId, g
        ])
    );

    let crossYear = 0;

    for (const y of years) {
        for (const g of y.completedGaps) {
            assert.deepStrictEqual(
                g, expected.get(g.performanceId)
            );

            const previous = sourceById.get(
                g.previousShowId
            );

            if (
                previous.chronologicalDate
                    .slice(0, 4) !== y.year
            ) {
                crossYear++;
            }
        }
    }

    assert(crossYear > 0);
});

test('Bustouts assigned to year of returning performance', () => {
    for (const y of years) {
        const ids = new Set(y.showIds);

        const expected = gaps.bustouts.filter(
            g => ids.has(g.showId)
        );

        assert.strictEqual(
            y.bustouts.length, expected.length
        );

        assert(y.bustouts.every(
            g => ids.has(g.showId)
        ));

        assert.strictEqual(
            y.summary.standardBustouts +
            y.summary.monsterGaps,
            y.summary.bustouts
        );
    }
});

test('Dropped songs compare consecutive calendar years', () => {
    for (const y of years) {
        const previous = years.find(p =>
            Number(p.year) === Number(y.year) - 1
        );

        const current = new Set(
            y.songs.map(s => s.identityKey)
        );

        const expected = previous
            ? previous.songs.filter(
                s => !current.has(s.identityKey)
            ).map(s => s.identityKey)
            : [];

        assert.deepStrictEqual(
            y.droppedSongs.map(s => s.identityKey),
            expected
        );
    }
});

console.log('\n=== ANNUAL TOURING INTEGRITY ===');

for (const type of ['venue', 'city', 'state']) {
    test(type + ': annual visits reconcile', () => {
        for (const y of years) {
            const locations = y[type === 'city' ? 'cities' : type + 's'];

            assert.strictEqual(
                locations.reduce(
                    (n, l) => n + l.count, 0
                ),
                y.summary.shows
            );
        }
    });

    test(type + ': first visits credited only once', () => {
        const seen = new Set();

        for (const y of years) {
            for (const l of y[type === 'city' ? 'cities' : type + 's']) {
                assert.strictEqual(
                    l.firstVisitedThisYear,
                    !seen.has(l.locationKey)
                );

                seen.add(l.locationKey);
            }
        }

        assert.strictEqual(
            seen.size,
            new Set(shows.map(
                s => getLocationKeys(s.venue)[type]
            )).size
        );
    });
}

console.log('\n=== ANNUAL OCCURRENCE INTEGRITY ===');

test('Position leaderboards reconcile by year and type', () => {
    for (const y of years) {
        const ids = new Set(y.showIds);

        for (const [type, list] of
            Object.entries(y.positions)
        ) {
            assert.strictEqual(
                list.reduce(
                    (n, s) => n + s.count, 0
                ),
                positions.occurrences.filter(
                    p => ids.has(p.showId) &&
                    p.type === type
                ).length
            );
        }
    }
});

test('Pairing histories restricted to selected year', () => {
    for (const y of years) {
        const ids = new Set(y.showIds);

        for (const p of y.pairings) {
            assert.strictEqual(
                p.count, p.history.length
            );

            assert(p.history.every(
                h => ids.has(h.showId)
            ));

            assert.strictEqual(
                p.ordinaryCount +
                p.stopStartCount +
                p.jammedThroughCount +
                p.unresolvedCount,
                p.count
            );
        }

        assert.strictEqual(
            y.pairings.reduce(
                (n, p) => n + p.count, 0
            ),
            y.summary.pairings
        );
    }
});

test('Recurring sequences require two occurrences that year', () => {
    for (const y of years) {
        const ids = new Set(y.showIds);

        for (const s of y.sequences) {
            assert(s.count >= 2);
            assert.strictEqual(
                s.count, s.history.length
            );

            assert(s.history.every(
                h => ids.has(h.showId)
            ));
        }
    }
});

test('Annual sandwich totals reconcile', () => {
    for (const y of years) {
        assert.strictEqual(
            y.sandwiches.reduce(
                (n, s) => n + s.count, 0
            ),
            y.summary.sandwiches
        );

        assert.strictEqual(
            y.sandwichHosts.reduce(
                (n, s) => n + s.count, 0
            ),
            y.summary.sandwiches
        );
    }
});

test('Named jam leaderboards exclude generic jams', () => {
    for (const y of years) {
        const ids = new Set(y.showIds);

        assert.strictEqual(
            y.jams.reduce(
                (n, r) => n + r.count, 0
            ),
            references.occurrences.filter(
                r => ids.has(r.showId) &&
                r.group === 'jam' &&
                !r.generic
            ).length
        );
    }
});

test('Tease leaderboards reconcile', () => {
    for (const y of years) {
        assert.strictEqual(
            y.teases.reduce(
                (n, r) => n + r.count, 0
            ),
            y.summary.teases
        );
    }
});

console.log('\n=== YEAR IN REVIEW INTEGRITY ===');

test('Highlight leaders match annual rankings', () => {
    for (const y of years) {
        const h = y.highlights;

        assert.deepStrictEqual(
            h.mostPlayedOriginal,
            y.originals[0] || null
        );

        assert.deepStrictEqual(
            h.mostPlayedCover,
            y.covers[0] || null
        );

        assert.deepStrictEqual(
            h.biggestBustout,
            y.bustouts[0] || null
        );

        assert.deepStrictEqual(
            h.mostJammedSong,
            y.jams[0] || null
        );

        assert.deepStrictEqual(
            h.mostTeasedSong,
            y.teases[0] || null
        );

        assert.deepStrictEqual(
            h.mostVisitedVenue,
            y.venues[0] || null
        );
    }
});

test('Years without setlists retain touring history', () => {
    for (const y of years) {
        if (y.summary.missingShows !== y.summary.shows) {
            continue;
        }

        assert.strictEqual(y.summary.totalPlays, 0);
        assert.strictEqual(y.summary.uniqueSongs, 0);
        assert(y.summary.uniqueVenues > 0);
        assert.strictEqual(
            y.highlights.mostPlayedOriginal, null
        );
        assert.strictEqual(
            y.highlights.mostPlayedCover, null
        );
    }
});

test('Annual statistics deterministic', () => {
    assert.deepStrictEqual(
        buildAnnualStatistics(shows, stats),
        result
    );
});

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
