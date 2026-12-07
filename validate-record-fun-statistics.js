const assert = require('assert');

const { shows } =
    require('./database/musical-events.json');

const homeMarket =
    require('./database/home-market.json');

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

const { buildRecordStatistics } =
    require('./build-record-statistics');

const { buildFunStatistics } =
    require('./build-fun-statistics');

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

const records = buildRecordStatistics(shows, stats);

stats.records = records;

const fun = buildFunStatistics(
    shows, stats, homeMarket
);

const all = fun.allTime;

const showMap = new Map(
    shows.map(s => [s.showId, s])
);

const showIndex = new Map(
    shows.map((s, i) => [s.showId, i])
);

const entryMap = new Map(
    shows.flatMap(s =>
        s.sets.flatMap(set =>
            set.entries.map(e => [e.entryId, e])
        )
    )
);

const pairMap = new Map(
    pairings.occurrences.map(p => [
        JSON.stringify([
            p.fromEntryId, p.toEntryId
        ]),
        p
    ])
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

function sum(items, field) {
    return items.reduce(
        (n, r) => n + r[field], 0
    );
}

function percentage(n, d) {
    return d
        ? Math.round(n / d * 1000) / 10
        : null;
}

console.log('\n=== RECORD TOTALS ===');

test('Every show represented exactly once', () => {
    assert.strictEqual(
        records.showRecords.length, shows.length
    );

    assert.strictEqual(
        new Set(records.showRecords.map(
            r => r.showId
        )).size,
        shows.length
    );
});

const totals = {
    songPlays: performances.summary.playCount,
    jams: references.summary.totalJams,
    teases: references.summary.totalTeases,
    splits: performances.summary.totalSplits,
    debuts: gaps.performanceGaps.filter(
        g => g.debut
    ).length,
    bustouts: gaps.bustouts.length,
    monsterGaps: gaps.summary.monsterGaps,
    segues: pairings.summary.totalSegues
};

for (const [field, expected] of
    Object.entries(totals)
) {
    test(field + ' reconcile', () => {
        assert.strictEqual(
            sum(records.showRecords, field),
            expected
        );
    });
}

console.log('\n=== RECORD ELIGIBILITY ===');

test('Record leaderboards exclude incomplete shows', () => {
    for (const list of Object.values(records.records)) {
        assert(list.every(r =>
            showMap.get(r.showId)
                .completeness.status === 'complete'
        ));
    }
});

test('Fewest songs excludes zero-song shows', () => {
    assert(records.records.fewestSongsInShow.every(
        r => r.songPlays > 0
    ));
});

test('Set records exclude encores', () => {
    assert(records.records.mostSongsInSet.every(
        r => !r.encore
    ));
});

test('Set song counts exclude duplicate segments', () => {
    for (const r of records.sets) {
        const set = showMap.get(r.showId)
            .sets.find(s => s.setIndex === r.setIndex);

        const expected = new Set(
            set.entries.filter(
                e => e.eligibility.fullPerformance
            ).map(e => e.identityKey)
        ).size;

        assert.strictEqual(r.songCount, expected);
    }
});

test('Record rankings correctly ordered', () => {
    const fields = {
        mostSongsInShow: 'songPlays',
        fewestSongsInShow: 'songPlays',
        mostSongsInSet: 'songCount',
        mostJamsInShow: 'jams',
        mostTeasesInShow: 'teases',
        mostSplitsInShow: 'splits',
        mostDebutsInShow: 'debuts',
        mostBustoutsInShow: 'bustouts'
    };

    for (const [name, field] of
        Object.entries(fields)
    ) {
        const list = records.records[name];

        for (let i = 1; i < list.length; i++) {
            assert(
                name === 'fewestSongsInShow'
                    ? list[i - 1][field] <= list[i][field]
                    : list[i - 1][field] >= list[i][field]
            );
        }
    }
});

console.log('\n=== CONNECTED RUNS AND STREAKS ===');

test('Connected runs contain confirmed segues only', () => {
    for (const run of records.connectedRuns) {
        assert.strictEqual(
            run.length, run.entryIds.length
        );

        assert.strictEqual(
            run.transitionTypes.length,
            run.length - 1
        );

        for (let i = 1; i < run.length; i++) {
            const p = pairMap.get(JSON.stringify([
                run.entryIds[i - 1],
                run.entryIds[i]
            ]));

            assert(p && p.connected);

            assert.strictEqual(
                p.type, run.transitionTypes[i - 1]
            );
        }
    }
});

test('Connected runs preserve transition notation', () => {
    for (const run of records.connectedRuns) {
        let expected = run.titles[0];

        for (let i = 1; i < run.length; i++) {
            expected += (
                run.transitionTypes[i - 1] ===
                    'jammed-through'
                    ? ' -> '
                    : ' > '
            ) + run.titles[i];
        }

        assert.strictEqual(run.display, expected);
    }
});

test('Connected runs remain within one set', () => {
    for (const run of records.connectedRuns) {
        for (const id of run.entryIds) {
            const e = entryMap.get(id);

            assert.strictEqual(e.showId, run.showId);
            assert.strictEqual(e.setIndex, run.setIndex);
        }
    }
});

test('Streaks contain consecutive shows', () => {
    for (const s of records.streaks) {
        assert.strictEqual(
            s.count, s.showIds.length
        );

        for (let i = 1; i < s.showIds.length; i++) {
            assert.strictEqual(
                showIndex.get(s.showIds[i]),
                showIndex.get(s.showIds[i - 1]) + 1
            );
        }
    }
});

test('Every streak show contains the full song', () => {
    const keys = new Set(
        performances.performances.map(p =>
            JSON.stringify([
                p.showId, p.identityKey
            ])
        )
    );

    for (const s of records.streaks) {
        for (const id of s.showIds) {
            assert(keys.has(JSON.stringify([
                id, s.identityKey
            ])));
        }
    }
});

test('Longest streak agrees with Just for Fun', () => {
    assert.strictEqual(
        all.creatureOfHabit.value,
        records.streaks[0].count
    );
});

console.log('\n=== MILESTONE INTEGRITY ===');

test('Milestones occur at multiples of 25', () => {
    assert(records.milestones.every(
        m => m.count > 0 && m.count % 25 === 0
    ));
});

test('Major milestones occur at multiples of 100', () => {
    for (const m of records.milestones) {
        assert.strictEqual(
            m.major, m.count % 100 === 0
        );
    }
});

test('Band show milestones use chronological order', () => {
    const list = records.milestones.filter(
        m => m.type === 'band-shows'
    );

    assert.strictEqual(
        list.length, Math.floor(shows.length / 25)
    );

    for (const m of list) {
        assert.strictEqual(
            shows[m.count - 1].showId, m.showId
        );
    }
});

test('Song milestones match actual play numbers', () => {
    const expected = gaps.performanceGaps.filter(
        g => g.playNumber % 25 === 0
    );

    const actual = records.milestones.filter(
        m => m.type === 'song-plays'
    );

    assert.strictEqual(actual.length, expected.length);

    for (const m of actual) {
        assert(expected.some(g =>
            g.showId === m.showId &&
            g.identityKey === m.identityKey &&
            g.playNumber === m.count
        ));
    }
});

test('Venue milestones match actual visit counts', () => {
    const visits = new Map();
    const expected = [];

    for (const show of shows) {
        const key = getLocationKeys(show.venue).venue;
        const count = (visits.get(key) || 0) + 1;

        visits.set(key, count);

        if (count % 25 === 0) {
            expected.push({
                showId: show.showId,
                locationKey: key,
                count
            });
        }
    }

    const actual = records.milestones.filter(
        m => m.type === 'venue-visits'
    ).map(m => ({
        showId: m.showId,
        locationKey: m.locationKey,
        count: m.count
    }));

    assert.deepStrictEqual(actual, expected);
});

test('Repertoire milestones follow setlist order', () => {
    const seen = new Set();
    const expected = [];

    for (const show of shows) {
        for (const set of show.sets) {
            for (const e of set.entries) {
                if (
                    !e.eligibility.fullPerformance ||
                    seen.has(e.identityKey)
                ) continue;

                seen.add(e.identityKey);

                if (seen.size % 25 === 0) {
                    expected.push({
                        showId: show.showId,
                        identityKey: e.identityKey,
                        count: seen.size
                    });
                }
            }
        }
    }

    const actual = records.milestones.filter(
        m => m.type === 'repertoire'
    ).map(m => ({
        showId: m.showId,
        identityKey: m.identityKey,
        count: m.count
    }));

    assert.deepStrictEqual(actual, expected);
});

console.log('\n=== JUST FOR FUN INTEGRITY ===');

test('Keep It Going reconciles', () => {
    assert.strictEqual(
        all.keepItGoing.numerator,
        pairings.summary.totalSegues
    );

    assert.strictEqual(
        all.keepItGoing.denominator,
        pairings.summary.totalPairings
    );

    assert.strictEqual(
        all.keepItGoing.value,
        percentage(
            pairings.summary.totalSegues,
            pairings.summary.totalPairings
        )
    );
});

test('Dont Stop Now reconciles', () => {
    assert.strictEqual(
        all.dontStopNow.value,
        percentage(
            pairings.summary.jammedThroughSegues,
            pairings.summary.totalSegues
        )
    );
});

test('One of a Kind reconciles', () => {
    const once = sequences.sandwiches.filter(
        s => s.count === 1
    ).length;

    assert.strictEqual(
        all.oneOfAKind.value,
        percentage(once, sequences.sandwiches.length)
    );
});

test('Home Sweet Home matches configured cities', () => {
    const home = new Set(
        homeMarket.cities.map(c => JSON.stringify(c))
    );

    const expected = shows.filter(s =>
        home.has(getLocationKeys(s.venue).city)
    );

    assert.deepStrictEqual(
        all.homeSweetHome.showIds,
        expected.map(s => s.showId)
    );

    assert.strictEqual(
        all.homeSweetHome.value,
        percentage(expected.length, shows.length)
    );
});

test('The Day Job includes every show once', () => {
    const ids = all.theDayJob.flatMap(d => d.showIds);

    assert.strictEqual(ids.length, shows.length);

    assert.strictEqual(
        new Set(ids).size, shows.length
    );
});

test('Weekday assignments match calendar dates', () => {
    for (let i = 0; i < 7; i++) {
        const day = all.theDayJob[i];

        for (const id of day.showIds) {
            const date = new Date(
                showMap.get(id).chronologicalDate +
                'T12:00:00Z'
            );

            assert.strictEqual(date.getUTCDay(), i);
        }
    }
});

test('Fresh Material uses complete shows only', () => {
    const complete = shows.filter(
        s => s.completeness.status === 'complete'
    );

    const ids = new Set(
        complete.map(s => s.showId)
    );

    const debuts = gaps.performanceGaps.filter(
        g => g.debut && ids.has(g.showId)
    );

    assert.strictEqual(
        all.freshMaterial.denominator,
        complete.length
    );

    assert.strictEqual(
        all.freshMaterial.numerator,
        debuts.length
    );

    assert.strictEqual(
        all.freshMaterial.value,
        Math.round(
            debuts.length / complete.length * 10
        ) / 10
    );
});

test('Deep Cuts matches one-time song plays', () => {
    const expected = performances.songs.filter(
        s => s.playCount === 1
    );

    assert.strictEqual(
        all.deepCuts.numerator, expected.length
    );

    assert.strictEqual(
        all.deepCuts.denominator,
        performances.songs.length
    );

    assert.deepStrictEqual(
        all.deepCuts.songs.map(
            s => s.identityKey
        ).sort(),
        expected.map(s => s.identityKey).sort()
    );
});

test('Full Circle requires distinct matching entries', () => {
    const expected = [];

    for (const show of shows) {
        if (
            show.completeness.status !== 'complete'
        ) continue;

        const entries = show.sets.flatMap(
            s => s.entries.filter(
                e => e.eligibility.musicalEntry
            )
        );

        if (entries.length < 2) continue;

        const first = entries[0];
        const last = entries[entries.length - 1];

        if (first.identityKey === last.identityKey) {
            expected.push(show.showId);
        }
    }

    assert.deepStrictEqual(
        all.fullCircle.shows.map(s => s.showId),
        expected
    );
});

console.log('\n=== ANNUAL FUN STATISTICS ===');

test('Annual coverage reconciles with all-time totals', () => {
    for (const field of [
        'shows',
        'completeShows',
        'partialShows',
        'missingShows'
    ]) {
        assert.strictEqual(
            fun.years.reduce(
                (n, y) => n + y.coverage[field], 0
            ),
            all.coverage[field]
        );
    }
});

test('Annual additive statistics reconcile', () => {
    for (const field of [
        'keepItGoing',
        'dontStopNow',
        'homeSweetHome',
        'freshMaterial'
    ]) {
        for (const key of [
            'numerator', 'denominator'
        ]) {
            assert.strictEqual(
                fun.years.reduce(
                    (n, y) => n + y[field][key], 0
                ),
                all[field][key]
            );
        }
    }

    assert.strictEqual(
        fun.years.reduce(
            (n, y) => n + (y.fullCircle.value || 0), 0
        ),
        all.fullCircle.value
    );
});

test('Annual streaks stay within selected year', () => {
    for (const y of fun.years) {
        for (const s of [
            ...y.creatureOfHabit.streaks,
            ...y.creatureOfHabit.leaders
        ]) {
            assert.strictEqual(
                s.count, s.showIds.length
            );

            assert(s.showIds.every(id =>
                showMap.get(id).chronologicalDate
                    .startsWith(y.year + '-')
            ));
        }
    }
});

test('Annual Deep Cuts uses selected year plays', () => {
    for (const y of fun.years) {
        const counts = new Map();

        for (const p of performances.performances) {
            if (
                !p.chronologicalDate.startsWith(
                    y.year + '-'
                )
            ) continue;

            counts.set(
                p.identityKey,
                (counts.get(p.identityKey) || 0) +
                    p.playCount
            );
        }

        assert.strictEqual(
            y.deepCuts.denominator, counts.size
        );

        assert.strictEqual(
            y.deepCuts.numerator,
            [...counts.values()].filter(
                n => n === 1
            ).length
        );
    }
});

test('Unavailable ratios remain null', () => {
    for (const y of fun.years) {
        for (const field of [
            'keepItGoing',
            'dontStopNow',
            'oneOfAKind',
            'freshMaterial',
            'deepCuts'
        ]) {
            if (!y[field].denominator) {
                assert.strictEqual(
                    y[field].value, null
                );
            }
        }

        if (!y.fullCircle.eligibleShows) {
            assert.strictEqual(
                y.fullCircle.value, null
            );
        }
    }
});

test('Annual weekday totals reconcile', () => {
    for (let i = 0; i < 7; i++) {
        assert.strictEqual(
            fun.years.reduce(
                (n, y) => n + y.theDayJob[i].count,
                0
            ),
            all.theDayJob[i].count
        );
    }
});

test('Percentage values stay within valid bounds', () => {
    for (const scope of [all, ...fun.years]) {
        for (const field of [
            'keepItGoing',
            'dontStopNow',
            'oneOfAKind',
            'homeSweetHome',
            'deepCuts'
        ]) {
            const value = scope[field].value;

            assert(
                value === null ||
                (value >= 0 && value <= 100)
            );
        }
    }
});

console.log('\n=== DETERMINISM ===');

test('Record statistics deterministic', () => {
    assert.deepStrictEqual(
        buildRecordStatistics(shows, stats),
        records
    );
});

test('Fun statistics deterministic', () => {
    assert.deepStrictEqual(
        buildFunStatistics(shows, stats, homeMarket),
        fun
    );
});

console.log('\n=== HOMEPAGE MILESTONE PREVIEW ===');

const latest = shows[shows.length - 1];

const latestMilestones = records.milestones.filter(
    m => m.showId === latest.showId
);

console.log('Latest show:', latest.eventDate);
console.log('Venue:', latest.venue.name);
console.log('Milestones:', latestMilestones.length);
console.log(
    'Homepage section:',
    latestMilestones.length ? 'VISIBLE' : 'HIDDEN'
);

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
