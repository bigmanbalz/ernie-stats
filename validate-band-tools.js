const assert = require('assert');

const { shows } =
    require('./database/musical-events.json');

const settings =
    require('./database/song-bank-settings.json');

const { validateSongBankSettings } =
    require('./validate-song-bank-settings');

const { buildPerformanceStatistics } =
    require('./build-performance-statistics');

const { buildGapStatistics } =
    require('./build-gap-statistics');

const { buildPositionStatistics } =
    require('./build-position-statistics');

const { buildLocationStatistics } =
    require('./build-location-statistics');

const { buildRegionStatistics } =
    require('./build-region-statistics');

const { buildOverallRotation } =
    require('./build-overall-rotation');

const { buildLocationRotation } =
    require('./build-location-rotation');

const { buildOnTheTable } =
    require('./build-on-the-table');

const {
    buildButtonStatistics,
    selectButtonEntry
} = require('./build-button-statistics');

const clone = value =>
    JSON.parse(JSON.stringify(value));

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        passed++;
        console.log('PASS | ' + name);
    } catch (error) {
        failed++;
        console.error(
            'FAIL | ' + name +
            '\n       ' + error.message
        );
    }
}

const performances =
    buildPerformanceStatistics(shows);

const gaps =
    buildGapStatistics(shows, performances);

const positions =
    buildPositionStatistics(shows, gaps);

const locations =
    buildLocationStatistics(
        shows, performances, gaps
    );

const originalPublicData = JSON.stringify({
    shows,
    performances,
    gaps,
    positions,
    locations
});

const originalSettings =
    JSON.stringify(settings);

function buildTools(config) {
    const overall = buildOverallRotation(
        shows,
        performances,
        gaps,
        config
    );

    const table = buildOnTheTable(
        shows,
        performances,
        positions,
        overall.songInventory,
        config
    );

    const button = buildButtonStatistics(
        shows,
        table.entryInventory,
        config
    );

    return { overall, table, button };
}

const baseline = buildTools(settings);

const allLocations = [
    ...locations.venues,
    ...locations.cities,
    ...locations.states
];

const locationResults = allLocations.map(
    location => ({
        location,
        result: buildLocationRotation(
            location,
            baseline.overall.songInventory,
            settings
        )
    })
);

function descending(items, field) {
    for (let i = 1; i < items.length; i++) {
        assert(
            items[i - 1][field] >=
                items[i][field],
            'Incorrect ranking: ' +
                items[i].title
        );
    }
}

function compareMembership(
    actual, expected, key
) {
    assert.deepStrictEqual(
        actual.map(s => s[key]).sort(),
        expected.map(s => s[key]).sort()
    );
}

console.log('\n=== SETTINGS VALIDATION ===');

test('Default settings accepted', () => {
    validateSongBankSettings(settings);
});

const invalidSettings = [
    ['Zero overall exclusion', s => {
        s.overall.recentExclusion = 0;
    }],
    ['Negative location exclusion', s => {
        s.location.recentExclusion = -1;
    }],
    ['Fractional Button minimum', s => {
        s.button.minimumPlays = 2.5;
    }],
    ['String instead of number', s => {
        s.button.minimumPlays = '5';
    }],
    ['Overall exclusion equals window', s => {
        s.overall.recentExclusion =
            s.overall.rotationWindow;
    }],
    ['Location exclusion exceeds window', s => {
        s.location.recentExclusion =
            s.location.rotationWindow + 1;
    }],
    ['Impossible overall falling-out minimum', s => {
        s.overall.fallingOutMinimum =
            s.overall.rotationWindow;
    }],
    ['Impossible local falling-out minimum', s => {
        s.location.fallingOutMinimum =
            s.location.rotationWindow;
    }],
    ['Invalid forgotten-gem range', s => {
        s.overall.forgottenMinimum =
            s.overall.longLostMinimum;
    }],
    ['Invalid overall overdue minimum', s => {
        s.overall.overdueMinimum = 1;
    }],
    ['Invalid local overdue minimum', s => {
        s.location.overdueMinimum = 1;
    }],
    ['Impossible Fresh for Here minimum', s => {
        s.location.freshMinimum =
            s.overall.rotationWindow + 1;
    }],
    ['Invalid display limit', s => {
        s.display.initialResultsPerCategory = 0;
    }],
    ['Missing Button minimum', s => {
        delete s.button.minimumPlays;
    }],
    ['Unsupported settings schema', s => {
        s.schemaVersion = 999;
    }]
];

for (const [name, mutate] of invalidSettings) {
    test(name + ' rejected', () => {
        const config = clone(settings);
        mutate(config);

        assert.throws(() =>
            validateSongBankSettings(config)
        );
    });
}

console.log('\n=== SHARED INVENTORY ===');

test('All full-song identities represented', () => {
    compareMembership(
        baseline.overall.songInventory,
        gaps.songs,
        'identityKey'
    );
});

test('Full-song play counts match public statistics', () => {
    const gapMap = new Map(
        gaps.songs.map(s => [
            s.identityKey, s
        ])
    );

    for (const song of
        baseline.overall.songInventory
    ) {
        assert.strictEqual(
            song.allTimePlays,
            gapMap.get(song.identityKey)
                .playCount
        );
    }
});

test('Shared inventory contains no duplicate identities', () => {
    const inventory =
        baseline.overall.songInventory;

    assert.strictEqual(
        new Set(
            inventory.map(s => s.identityKey)
        ).size,
        inventory.length
    );
});

test('Entry inventory contains no duplicate records', () => {
    const inventory =
        baseline.table.entryInventory;

    assert.strictEqual(
        new Set(
            inventory.map(s => s.inventoryKey)
        ).size,
        inventory.length
    );
});

test('Inventory counts reconcile with source entries', () => {
    const entryMap = new Map();
    const expected = new Map();

    function add(identity, category, count) {
        const key = JSON.stringify([
            identity, category
        ]);

        expected.set(
            key,
            (expected.get(key) || 0) + count
        );
    }

    for (const show of shows) {
        for (const set of show.sets) {
            for (const entry of set.entries) {
                entryMap.set(
                    entry.entryId, entry
                );

                if (!entry.identityKey) continue;

                if (
                    !entry.eligibility.fullPerformance &&
                    (
                        entry.category === 'other' ||
                        (
                            ['jam', 'tease'].includes(
                                entry.category
                            ) &&
                            entry.eligibility
                                .standaloneMusicalEntry
                        )
                    )
                ) {
                    add(
                        entry.identityKey,
                        entry.category,
                        1
                    );
                }
            }
        }
    }

    for (const p of performances.performances) {
        const categories = new Set(
            p.segmentEntryIds.map(id =>
                entryMap.get(id).category
            ).filter(category =>
                ['original', 'cover'].includes(
                    category
                )
            )
        );

        for (const category of categories) {
            add(
                p.identityKey,
                category,
                p.playCount
            );
        }
    }

    assert.strictEqual(
        baseline.table.entryInventory.length,
        expected.size
    );

    for (const item of
        baseline.table.entryInventory
    ) {
        assert.strictEqual(
            item.occurrenceCount,
            expected.get(item.inventoryKey)
        );
    }
});

console.log('\n=== OVERALL ROTATION ===');

const overallConfig = settings.overall;

const overallRules = [
    [
        'mostPlayedNotRecentlyPlayed',
        s => s.recentPlays === 0,
        'allTimePlays'
    ],
    [
        'recentlyFallingOut',
        s =>
            s.recentPlays === 0 &&
            s.fallingOutPlays >=
                overallConfig.fallingOutMinimum,
        'fallingOutPlays'
    ],
    [
        'mostPlayedInRecentShows',
        s => s.rotationPlays > 0,
        'rotationPlays'
    ],
    [
        'longLostRegulars',
        s =>
            s.allTimePlays >=
                overallConfig.longLostMinimum &&
            s.rotationPlays === 0,
        'currentGap'
    ],
    [
        'overdueForReturn',
        s =>
            s.allTimePlays >=
                overallConfig.overdueMinimum &&
            s.recentPlays === 0 &&
            s.overdueFactor > 1,
        'overdueFactor'
    ],
    [
        'forgottenGems',
        s =>
            s.allTimePlays >=
                overallConfig.forgottenMinimum &&
            s.allTimePlays <
                overallConfig.longLostMinimum &&
            s.rotationPlays === 0,
        'currentGap'
    ]
];

for (const [key, rule, rank] of overallRules) {
    test(key + ': complete eligibility and ranking', () => {
        for (const category of [
            'original', 'cover'
        ]) {
            const actual =
                baseline.overall.lists[key][
                    category + 's'
                ];

            const expected =
                baseline.overall.songInventory
                    .filter(s =>
                        s.categories.includes(
                            category
                        ) && rule(s)
                    );

            compareMembership(
                actual,
                expected,
                'identityKey'
            );

            descending(actual, rank);
        }
    });
}

console.log('\n=== LOCATION ROTATION ===');

const localConfig = settings.location;

const locationRules = [
    [
        'alwaysPlayedHere',
        s =>
            s.localShowsPlayed > 0 &&
            s.recentVisitPlays === 0,
        'localShowsPlayed'
    ],
    [
        'recentlyFallingOut',
        (s, result) =>
            result.coverage.fallingOutAvailable &&
            s.recentVisitPlays === 0 &&
            s.fallingOutPlays >=
                localConfig.fallingOutMinimum,
        'fallingOutPlays'
    ],
    [
        'freshForHere',
        s =>
            s.localPlays === 0 &&
            s.overallRotationPlays >=
                localConfig.freshMinimum,
        'overallRotationPlays'
    ],
    [
        'regularsNeverPlayedHere',
        s =>
            s.localPlays === 0 &&
            s.allTimePlays >=
                localConfig.neverPlayedMinimum,
        'allTimePlays'
    ],
    [
        'overdueForReturn',
        s =>
            s.localPlays >=
                localConfig.overdueMinimum &&
            s.recentVisitPlays === 0 &&
            s.localOverdueFactor > 1,
        'localOverdueFactor'
    ],
    [
        'onlyPlayedHereOnce',
        s => s.localPlays === 1,
        'onceHereScore'
    ]
];

for (const [key, rule, rank] of locationRules) {
    test(
        key + ': eligibility and ranking at all locations',
        () => {
            for (const { result } of locationResults) {
                for (const group of [
                    'originals', 'covers'
                ]) {
                    const list =
                        result.lists[key][group];

                    assert(
                        list.every(s =>
                            rule(s, result)
                        )
                    );

                    descending(list, rank);

                    assert.strictEqual(
                        new Set(
                            list.map(s =>
                                s.identityKey
                            )
                        ).size,
                        list.length
                    );
                }
            }
        }
    );
}

test('Local play counts match public location data', () => {
    for (const { location, result } of
        locationResults
    ) {
        const map = new Map(
            location.songs.map(s => [
                s.identityKey, s.playCount
            ])
        );

        for (const groups of
            Object.values(result.lists)
        ) {
            for (const list of Object.values(groups)) {
                for (const song of list) {
                    assert.strictEqual(
                        song.localPlays,
                        map.get(song.identityKey) || 0
                    );
                }
            }
        }
    }
});

test('Only Played Here Once scores are exact', () => {
    for (const { result } of locationResults) {
        for (const list of Object.values(
            result.lists.onlyPlayedHereOnce
        )) {
            for (const song of list) {
                assert.strictEqual(
                    song.onceHereScore,
                    song.allTimePlays *
                        song.allShowsSincePlayedHere
                );

                assert.strictEqual(
                    song.localOverdueFactor,
                    null
                );
            }
        }
    }
});

test('Never-played songs have no local overdue factor', () => {
    for (const { result } of locationResults) {
        for (const key of [
            'freshForHere',
            'regularsNeverPlayedHere'
        ]) {
            for (const list of Object.values(
                result.lists[key]
            )) {
                for (const song of list) {
                    assert.strictEqual(
                        song.localOverdueFactor,
                        null
                    );
                }
            }
        }
    }
});

test('Small locations suppress Recently Falling Out', () => {
    for (const { result } of locationResults) {
        if (!result.coverage.fallingOutAvailable) {
            assert.strictEqual(
                result.lists.recentlyFallingOut
                    .originals.length,
                0
            );

            assert.strictEqual(
                result.lists.recentlyFallingOut
                    .covers.length,
                0
            );
        }
    }
});

test('Missing setlists retained in location coverage', () => {
    for (const { location, result } of
        locationResults
    ) {
        const coverage = result.coverage;

        assert.strictEqual(
            coverage.completeSetlists +
            coverage.partialSetlists +
            coverage.missingSetlists,
            location.showCount
        );
    }
});

console.log('\n=== REGION COMPATIBILITY ===');

const regionConfig = {
    schemaVersion: 1,
    regions: [
        {
            id: 'validation-region-a',
            name: 'Validation Region A',
            cities: [
                ['Patchogue', 'NY'],
                ['Bayport', 'NY']
            ]
        },
        {
            id: 'validation-region-b',
            name: 'Validation Region B',
            cities: [
                ['Bayport', 'NY'],
                ['Sayville', 'NY']
            ]
        }
    ]
};

const testRegions = buildRegionStatistics(
    shows,
    performances,
    gaps,
    regionConfig
);

test('Overlapping regions generated', () => {
    assert.strictEqual(
        testRegions.regions.length, 2
    );

    assert(
        testRegions.summary.totalRegionalVisits >
        testRegions.summary.uniqueAssignedShows
    );
});

test('No duplicate shows within individual regions', () => {
    for (const region of testRegions.regions) {
        assert.strictEqual(
            new Set(region.showIds).size,
            region.showCount
        );
    }
});

test('Location Rotation supports configured regions', () => {
    for (const region of testRegions.regions) {
        const result = buildLocationRotation(
            region,
            baseline.overall.songInventory,
            settings
        );

        assert.strictEqual(
            result.type, 'region'
        );

        assert.strictEqual(
            result.coverage.totalVisits,
            region.showCount
        );

        assert.strictEqual(
            Object.keys(result.lists).length,
            6
        );
    }
});

console.log('\n=== ON THE TABLE ===');

const tableConfig = settings.onTheTable;

const tableRules = [
    [
        'allAvailableEntries',
        () => true,
        'occurrenceCount'
    ],
    [
        'availableSetOpeners',
        s =>
            s.category !== 'other' &&
            s.setOpenerCount >=
                tableConfig.minimumPositionAppearances,
        'setOpenerCount'
    ],
    [
        'availableShowClosers',
        s =>
            s.category !== 'other' &&
            s.showCloserCount >=
                tableConfig.minimumPositionAppearances,
        'showCloserCount'
    ]
];

for (const [key, rule, rank] of tableRules) {
    test(key + ': complete eligibility and ranking', () => {
        const actual = Object.values(
            baseline.table.lists[key]
        ).flat();

        const expected =
            baseline.table.entryInventory
                .filter(s =>
                    !s.recentlyPlayed &&
                    s.occurrenceCount >=
                        tableConfig.minimumOccurrences &&
                    rule(s)
                );

        compareMembership(
            actual, expected, 'inventoryKey'
        );

        for (const list of Object.values(
            baseline.table.lists[key]
        )) {
            descending(list, rank);
        }
    });
}

console.log('\n=== BUTTON ===');

const buttonConfig = settings.button;

for (const [key, pool] of Object.entries(
    baseline.button.pools
)) {
    test(key + ': complete eligible identity pool', () => {
        const excluded = new Set(
            baseline.button.excludedShowIds
        );

        const inventory =
            baseline.table.entryInventory;

        const recent = new Set(
            inventory.filter(s =>
                s.showIds.some(id =>
                    excluded.has(id)
                )
            ).map(s => s.identityKey)
        );

        const expected = inventory.filter(s => {
            if (recent.has(s.identityKey)) {
                return false;
            }

            if (
                s.occurrenceCount <
                    buttonConfig.minimumPlays
            ) {
                return false;
            }

            const allowed =
                ['original', 'cover'].includes(
                    s.category
                ) || s.genericJam;

            if (!allowed) return false;

            if (key === 'originals') {
                return (
                    s.category === 'original' ||
                    s.genericJam
                );
            }

            if (key === 'covers') {
                return s.category === 'cover';
            }

            if (key === 'setOpeners') {
                return s.setOpenerCount >=
                    buttonConfig
                        .minimumPositionAppearances;
            }

            return s.showCloserCount >=
                buttonConfig
                    .minimumPositionAppearances;
        });

        assert.deepStrictEqual(
            pool.map(s => s.identityKey).sort(),
            [...new Set(
                expected.map(s => s.identityKey)
            )].sort()
        );
    });

    test(key + ': every candidate selectable', () => {
        for (let i = 0; i < pool.length; i++) {
            assert.strictEqual(
                selectButtonEntry(
                    baseline.button,
                    key,
                    () => (i + 0.5) / pool.length
                ),
                pool[i]
            );
        }
    });
}

test('Generic Jam eligible after exclusion shortened', () => {
    const config = clone(settings);
    config.button.recentExclusion = 1;

    const result = buildButtonStatistics(
        shows,
        baseline.table.entryInventory,
        config
    );

    assert(
        result.pools.originals.some(s =>
            s.title === 'Jam' && s.genericJam
        )
    );

    assert(
        result.pools.setOpeners.some(s =>
            s.title === 'Jam' && s.genericJam
        )
    );

    assert(
        !result.pools.covers.some(s =>
            s.genericJam
        )
    );
});

test('Named jams and teases excluded', () => {
    for (const pool of Object.values(
        baseline.button.pools
    )) {
        assert(
            pool.every(s =>
                ['original', 'cover'].includes(
                    s.category
                ) || s.genericJam
            )
        );
    }
});

test('Invalid random values rejected', () => {
    for (const value of [
        -1, 1, NaN, Infinity
    ]) {
        assert.throws(() =>
            selectButtonEntry(
                baseline.button,
                'originals',
                () => value
            )
        );
    }
});

test('Empty pool returns no selection', () => {
    assert.strictEqual(
        selectButtonEntry(
            { pools: { empty: [] } },
            'empty'
        ),
        null
    );
});

console.log('\n=== SETTINGS INDEPENDENCE ===');

test('On the Table changes do not affect Button', () => {
    const config = clone(settings);
    config.onTheTable.minimumOccurrences = 999;

    const changed = buildTools(config);

    assert.deepStrictEqual(
        changed.button,
        baseline.button
    );

    assert.deepStrictEqual(
        changed.overall,
        baseline.overall
    );

    assert(
        Object.values(changed.table.lists)
            .every(groups =>
                Object.values(groups)
                    .every(list => !list.length)
            )
    );
});

test('Button changes do not affect On the Table', () => {
    const config = clone(settings);
    config.button.minimumPlays = 999;

    const changed = buildTools(config);

    assert.deepStrictEqual(
        changed.table,
        baseline.table
    );

    assert.deepStrictEqual(
        changed.overall,
        baseline.overall
    );

    assert(
        Object.values(changed.button.pools)
            .every(list => !list.length)
    );
});

test('Overall exclusion changes rotation eligibility', () => {
    const config = clone(settings);
    config.overall.recentExclusion = 3;

    const changed = buildTools(config);

    assert.strictEqual(
        changed.overall.coverage.excludedShows,
        3
    );

    assert(
        changed.overall.lists
            .mostPlayedNotRecentlyPlayed
            .originals.length >=
        baseline.overall.lists
            .mostPlayedNotRecentlyPlayed
            .originals.length
    );

    assert.deepStrictEqual(
        changed.button,
        baseline.button
    );
});

test('Local exclusion independently changes local windows', () => {
    const config = clone(settings);
    config.location.recentExclusion = 3;

    const location = locations.venues.find(
        s => s.name === '89 North'
    );

    const result = buildLocationRotation(
        location,
        baseline.overall.songInventory,
        config
    );

    assert.strictEqual(
        result.coverage.excludedVisits, 3
    );

    assert.strictEqual(
        result.coverage.rotationVisits,
        settings.location.rotationWindow
    );

    assert.deepStrictEqual(
        buildTools(config),
        baseline
    );
});

test('Display limit does not truncate actual inventory', () => {
    const config = clone(settings);
    config.display.initialResultsPerCategory = 1;

    const changed = buildTools(config);

    assert.deepStrictEqual(
        changed.overall.lists,
        baseline.overall.lists
    );

    assert.deepStrictEqual(
        changed.table,
        baseline.table
    );

    assert.deepStrictEqual(
        changed.button,
        baseline.button
    );
});

test('Restoring defaults reproduces original results', () => {
    assert.deepStrictEqual(
        buildTools(clone(settings)),
        baseline
    );
});

console.log('\n=== DATA PROTECTION ===');

test('Public statistical data remains unchanged', () => {
    assert.strictEqual(
        JSON.stringify({
            shows,
            performances,
            gaps,
            positions,
            locations
        }),
        originalPublicData
    );
});

test('Original settings remain unchanged', () => {
    assert.strictEqual(
        JSON.stringify(settings),
        originalSettings
    );
});

console.log('\n==============================');
console.log('BAND TOOLS VALIDATION');
console.log('Passed: ' + passed);
console.log('Failed: ' + failed);
console.log('Total:  ' + (passed + failed));
console.log('==============================');

if (failed) process.exitCode = 1;
