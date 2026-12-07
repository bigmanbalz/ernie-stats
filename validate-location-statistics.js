const assert = require('assert');

const { shows } =
    require('./database/musical-events.json');

const { buildPerformanceStatistics } =
    require('./build-performance-statistics');

const { buildGapStatistics } =
    require('./build-gap-statistics');

const {
    getLocationKeys,
    buildLocationStatistics
} = require('./build-location-statistics');

const {
    validateRegions,
    buildRegionStatistics
} = require('./build-region-statistics');

const performances = buildPerformanceStatistics(shows);
const gaps = buildGapStatistics(shows, performances);

const locations = buildLocationStatistics(
    shows, performances, gaps
);

const originalShows = JSON.stringify(shows);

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

function region(id, name, cities) {
    return { id, name, cities };
}

function config(regions) {
    return { schemaVersion: 1, regions };
}

function build(regions) {
    return buildRegionStatistics(
        shows,
        performances,
        gaps,
        config(regions)
    );
}

const patchogue = region(
    'patchogue-area',
    'Patchogue Area',
    [
        ['Patchogue', 'NY'],
        ['Bayport', 'NY'],
        ['Sayville', 'NY']
    ]
);

const huntington = region(
    'huntington-area',
    'Huntington Area',
    [
        ['Huntington', 'NY'],
        ['Greenlawn', 'NY']
    ]
);

const regional = build([patchogue, huntington]);

const sourceById = new Map(
    shows.map(s => [s.showId, s])
);

const globalSongs = new Map(
    gaps.songs.map(s => [s.identityKey, s])
);

console.log('\n=== EXACT LOCATION INTEGRITY ===');

for (const type of ['venues', 'cities', 'states']) {

    test(type + ': every show counted once', () => {
        const ids = locations[type].flatMap(
            l => l.showIds
        );

        assert.strictEqual(ids.length, shows.length);

        assert.strictEqual(
            new Set(ids).size, shows.length
        );
    });

    test(type + ': full plays reconcile', () => {
        assert.strictEqual(
            locations[type].reduce(
                (n, l) => n + l.totalSongPlays, 0
            ),
            performances.summary.playCount
        );
    });

    test(type + ': full debuts reconcile', () => {
        assert.strictEqual(
            locations[type].reduce(
                (n, l) => n + l.debutCount, 0
            ),
            gaps.performanceGaps.filter(
                g => g.debut
            ).length
        );
    });

    test(type + ': completeness totals reconcile', () => {
        for (const l of locations[type]) {
            assert.strictEqual(
                l.completeShows +
                l.partialShows +
                l.missingShows,
                l.showCount
            );
        }
    });

    test(type + ': chronological visit histories', () => {
        for (const l of locations[type]) {
            assert.strictEqual(
                l.firstVisit.showId,
                l.showIds[0]
            );

            assert.strictEqual(
                l.lastVisit.showId,
                l.showIds[l.showIds.length - 1]
            );

            for (let i = 1; i < l.shows.length; i++) {
                assert(
                    l.shows[i].showIndex >
                    l.shows[i - 1].showIndex
                );
            }
        }
    });

    test(type + ': annual totals reconcile', () => {
        for (const l of locations[type]) {
            assert.strictEqual(
                Object.values(l.years).reduce(
                    (n, count) => n + count, 0
                ),
                l.showCount
            );
        }
    });
}

console.log('\n=== LOCATION GAP INTEGRITY ===');

const allLocations = [
    ...locations.venues,
    ...locations.cities,
    ...locations.states,
    ...regional.regions
];

test('Local song gaps calculated from local visits', () => {
    for (const l of allLocations) {
        for (const s of l.songs) {
            const lastIndex = l.showIds.indexOf(
                s.lastPlayed.showId
            );

            assert.strictEqual(
                s.localCurrentGap,
                l.showCount - lastIndex - 1
            );
        }
    }
});

test('All shows since local play calculated globally', () => {
    for (const l of allLocations) {
        for (const s of l.songs) {
            assert.strictEqual(
                s.allShowsSincePlayedHere,
                shows.length - 1 -
                s.lastPlayed.showIndex
            );
        }
    }
});

test('All-time gaps remain independent of location', () => {
    for (const l of allLocations) {
        for (const s of l.songs) {
            assert.strictEqual(
                s.allTimeCurrentGap,
                globalSongs.get(s.identityKey)
                    .currentGap
            );
        }
    }
});

test('Historical local gaps reconcile', () => {
    for (const l of allLocations) {
        for (const s of l.songs) {
            const expected = [];

            for (let i = 1; i < s.history.length; i++) {
                expected.push(
                    s.history[i].localShowIndex -
                    s.history[i - 1].localShowIndex - 1
                );
            }

            assert.deepStrictEqual(
                s.completedGaps, expected
            );
        }
    }
});

test('Location exclusivity matches global play totals', () => {
    for (const l of allLocations) {
        for (const s of l.songs) {
            assert.strictEqual(
                s.exclusiveToLocation,
                s.playCount === s.allTimePlayCount
            );
        }
    }
});

test('Local song histories contain unique shows', () => {
    for (const l of allLocations) {
        for (const s of l.songs) {
            assert.strictEqual(
                new Set(s.history.map(
                    h => h.showId
                )).size,
                s.history.length
            );

            assert.strictEqual(
                s.showCount, s.history.length
            );
        }
    }
});

test('Missing setlists count toward location visits', () => {
    for (const l of allLocations) {
        assert.strictEqual(
            l.missingShows,
            l.showIds.filter(id =>
                sourceById.get(id)
                    .completeness.status === 'missing'
            ).length
        );
    }
});

console.log('\n=== REGION CONFIGURATION RULES ===');

test('Empty configuration is valid', () => {
    const r = build([]);

    assert.strictEqual(r.regions.length, 0);
    assert.strictEqual(
        r.summary.unassignedShows, shows.length
    );
});

test('Duplicate region IDs rejected', () => {
    assert.throws(() => validateRegions(
        config([
            patchogue,
            { ...huntington, id: patchogue.id }
        ]),
        shows
    ));
});

test('Duplicate region names rejected', () => {
    assert.throws(() => validateRegions(
        config([
            patchogue,
            {
                ...huntington,
                name: patchogue.name.toUpperCase()
            }
        ]),
        shows
    ));
});

test('Invalid region IDs rejected', () => {
    assert.throws(() => validateRegions(
        config([
            { ...patchogue, id: 'Invalid ID!' }
        ]),
        shows
    ));
});

test('Empty city membership rejected', () => {
    assert.throws(() => validateRegions(
        config([
            { ...patchogue, cities: [] }
        ]),
        shows
    ));
});

test('Duplicate city membership rejected', () => {
    assert.throws(() => validateRegions(
        config([{
            ...patchogue,
            cities: [
                ['Patchogue', 'NY'],
                ['Patchogue', 'NY']
            ]
        }]),
        shows
    ));
});

test('Unknown cities generate warnings', () => {
    const r = build([
        region(
            'future-market',
            'Future Market',
            [['Test Future City', 'NY']]
        )
    ]);

    assert.strictEqual(r.warnings.length, 1);
    assert.strictEqual(r.regions[0].showCount, 0);
    assert.strictEqual(r.regions[0].lastVisit, null);
});

test('Regions may overlap without duplicate internal shows', () => {
    const r = build([
        patchogue,
        region(
            'overlapping-market',
            'Overlapping Market',
            [['Patchogue', 'NY']]
        )
    ]);

    const expected = r.regions.find(
        x => x.regionId === patchogue.id
    ).showCount;

    assert.strictEqual(
        r.summary.uniqueAssignedShows, expected
    );

    assert(
        r.summary.totalRegionalVisits >
        r.summary.uniqueAssignedShows
    );

    for (const l of r.regions) {
        assert.strictEqual(
            new Set(l.showIds).size,
            l.showCount
        );
    }
});

test('Regions may cross state lines', () => {
    const r = build([
        region(
            'cross-state-test',
            'Cross State Test',
            [
                ['New Haven', 'CT'],
                ['Boston', 'MA']
            ]
        )
    ]).regions[0];

    assert.deepStrictEqual(
        r.stateCodes, ['CT', 'MA']
    );

    const expected = shows.filter(s =>
        (
            s.venue.city.name === 'New Haven' &&
            s.venue.city.stateCode === 'CT'
        ) ||
        (
            s.venue.city.name === 'Boston' &&
            s.venue.city.stateCode === 'MA'
        )
    ).length;

    assert.strictEqual(r.showCount, expected);
});

console.log('\n=== REGIONAL ARCHIVE INTEGRITY ===');

test('Regional shows match configured city membership', () => {
    for (const r of regional.regions) {
        const keys = new Set(
            r.configuredCities.map(
                c => JSON.stringify(c)
            )
        );

        const expected = shows.filter(s =>
            keys.has(getLocationKeys(s.venue).city)
        ).map(s => s.showId);

        assert.deepStrictEqual(r.showIds, expected);
    }
});

test('Regional play totals reconcile with source performances', () => {
    for (const r of regional.regions) {
        const ids = new Set(r.showIds);

        const expected = performances.performances
            .filter(p => ids.has(p.showId))
            .reduce((n, p) => n + p.playCount, 0);

        assert.strictEqual(r.totalSongPlays, expected);
    }
});

test('Regional debuts are true band debuts', () => {
    for (const r of regional.regions) {
        const ids = new Set(r.showIds);

        const expected = gaps.performanceGaps
            .filter(g =>
                g.debut && ids.has(g.showId)
            );

        assert.deepStrictEqual(r.debuts, expected);
    }
});

test('Regional venue and city counts reconcile', () => {
    for (const r of regional.regions) {
        const keys = r.showIds.map(id =>
            getLocationKeys(sourceById.get(id).venue)
        );

        assert.strictEqual(
            r.venueCount,
            new Set(keys.map(k => k.venue)).size
        );

        assert.strictEqual(
            r.cityCount,
            new Set(keys.map(k => k.city)).size
        );
    }
});

test('Original venue information preserved throughout regions', () => {
    for (const r of regional.regions) {
        const records = [
            ...r.shows,
            r.firstVisit,
            r.lastVisit,
            ...r.debuts,
            ...r.songs.flatMap(s => [
                ...s.history,
                s.firstPlayed,
                s.lastPlayed
            ])
        ].filter(Boolean);

        for (const record of records) {
            assert.deepStrictEqual(
                record.venue,
                sourceById.get(record.showId).venue
            );
        }
    }
});

test('Assigned and unassigned shows reconcile', () => {
    assert.strictEqual(
        regional.summary.uniqueAssignedShows +
        regional.summary.unassignedShows,
        shows.length
    );
});

test('Regional calculations do not mutate source shows', () => {
    assert.strictEqual(
        JSON.stringify(shows), originalShows
    );
});

test('Exact location statistics deterministic', () => {
    assert.deepStrictEqual(
        buildLocationStatistics(
            shows, performances, gaps
        ),
        locations
    );
});

test('Regional statistics deterministic', () => {
    assert.deepStrictEqual(
        build([patchogue, huntington]),
        regional
    );
});

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
