/**
 * Cross-engine regression tests.
 *
 * Individual validators verify statistical rules.
 * This suite verifies consistency between engines,
 * calculation precision and public/private boundaries.
 *
 * All changes are simulated in memory.
 */

const assert = require('assert');

const { readInputs } =
    require('./generate-statistical-database');

const { buildStatisticalData } =
    require('./build-statistical-data');

const {
    projectPublicData,
    validatePublicData
} = require('./project-public-data');

const inputs = readInputs();
const originalInputs = JSON.stringify(inputs);
const result = buildStatisticalData(inputs);

const pub = result.publicData;
const priv = result.privateData;
const stats = pub.statistics;

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        passed++;
        console.log('PASS | ' + name);
    } catch (error) {
        failed++;
        console.error('FAIL | ' + name);
        console.error(error.stack);
    }
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function sum(items, field) {
    return items.reduce(
        (total, item) => total + item[field],
        0
    );
}

function approximately(actual, expected) {
    assert(
        Math.abs(actual - expected) < 1e-9,
        'Expected ' + expected +
        ', received ' + actual
    );
}

console.log('=== STATISTICAL PRECISION ===');

test('Exact global gap averages reconcile', () => {
    for (const song of stats.gaps.songs) {
        const gaps = stats.gaps.performanceGaps
            .filter(record =>
                record.identityKey ===
                    song.identityKey &&
                record.gap !== null
            )
            .map(record => record.gap);

        if (!gaps.length) {
            assert.strictEqual(
                song.averageGapExact, null
            );
            continue;
        }

        const expected = gaps.reduce(
            (a, b) => a + b, 0
        ) / gaps.length;

        approximately(
            song.averageGapExact,
            expected
        );
    }
});

test('Displayed global averages rounded correctly', () => {
    for (const song of stats.gaps.songs) {
        if (song.averageGapExact === null) {
            assert.strictEqual(
                song.averageGap, null
            );
            continue;
        }

        assert.strictEqual(
            song.averageGap,
            Math.round(
                song.averageGapExact * 10
            ) / 10
        );
    }
});

test('Overall overdue factors use exact averages', () => {
    for (const song of
        priv.bandTools.overallRotation.songInventory
    ) {
        if (!(song.averageGapExact > 0)) {
            assert.strictEqual(
                song.overdueFactor, null
            );
            continue;
        }

        const expected =
            song.currentGap /
            song.averageGapExact;

        approximately(
            song.overdueFactor,
            expected
        );
    }
});

test('Local overdue factors use exact averages', () => {
    for (const group of Object.values(
        priv.bandTools.locationRotation
    )) {
        for (const location of group) {
            for (const list of Object.values(
                location.lists
            )) {
                for (const category of Object.values(list)) {
                    if (!Array.isArray(category)) continue;

                    for (const song of category) {
                        if (
                            song.localShowsPlayed < 2 ||
                            !(song.localAverageGapExact > 0)
                        ) {
                            assert.strictEqual(
                                song.localOverdueFactor,
                                null
                            );
                            continue;
                        }

                        approximately(
                            song.localOverdueFactor,
                            song.localCurrentGap /
                            song.localAverageGapExact
                        );
                    }
                }
            }
        }
    }
});

console.log('\n=== LOCATION REFERENCE HISTORIES ===');

for (const group of [
    'venues', 'cities', 'states'
]) {
    const locations =
        stats.locationReferences[group];

    test(group + ': jam totals reconcile', () => {
        assert.strictEqual(
            sum(
                locations.map(l => l.summary),
                'totalJams'
            ),
            stats.references.summary.totalJams
        );
    });

    test(group + ': tease totals reconcile', () => {
        assert.strictEqual(
            sum(
                locations.map(l => l.summary),
                'totalTeases'
            ),
            stats.references.summary.totalTeases
        );
    });

    test(group + ': song histories reconcile', () => {
        for (const location of locations) {
            assert.strictEqual(
                sum(location.songs, 'jamCount'),
                location.summary.totalJams
            );

            assert.strictEqual(
                sum(location.songs, 'teaseCount'),
                location.summary.totalTeases
            );

            for (const song of location.songs) {
                assert.strictEqual(
                    song.jamHistory.length,
                    song.jamCount
                );

                assert.strictEqual(
                    song.teaseHistory.length,
                    song.teaseCount
                );
            }
        }
    });

    test(group + ': histories belong to location', () => {
        const locationMap = new Map(
            stats.locations[group].map(
                location => [
                    location.locationKey,
                    new Set(location.showIds)
                ]
            )
        );

        for (const location of locations) {
            const showIds =
                locationMap.get(location.locationKey);

            assert(showIds);

            for (const song of location.songs) {
                for (const record of [
                    ...song.jamHistory,
                    ...song.teaseHistory
                ]) {
                    assert(showIds.has(record.showId));
                }
            }
        }
    });
}

console.log('\n=== INTEGRATED ENGINE ===');

test('Full performance totals reconcile', () => {
    const expected = result.summary.fullSongPlays;

    assert.strictEqual(
        sum(stats.gaps.songs, 'playCount'),
        expected
    );

    assert.strictEqual(
        sum(
            stats.performances.performances,
            'playCount'
        ),
        expected
    );

    assert.strictEqual(
        sum(
            stats.annual.years.map(y => y.summary),
            'totalPlays'
        ),
        expected
    );

    assert.strictEqual(
        sum(
            priv.bandTools.overallRotation.songInventory,
            'allTimePlays'
        ),
        expected
    );
});

test('Public and private archive identities match', () => {
    assert.strictEqual(
        pub.archiveBuildId,
        priv.archiveBuildId
    );

    assert.strictEqual(
        pub.archiveBuildId,
        result.archiveBuildId
    );
});

test('Song identities are unique', () => {
    const keys = pub.identities.map(
        identity => identity.identityKey
    );

    assert.strictEqual(
        new Set(keys).size,
        keys.length
    );
});

test('Identical inputs reproduce identical output', () => {
    assert.deepStrictEqual(
        buildStatisticalData(inputs),
        result
    );
});

console.log('\n=== SETTINGS INDEPENDENCE ===');

const changed = clone(inputs);

changed.songBankSettings.button.minimumPlays =
    Number.MAX_SAFE_INTEGER;

const modified =
    buildStatisticalData(changed);

test('Private settings preserve public data', () => {
    assert.deepStrictEqual(
        modified.publicData,
        pub
    );
});

test('Private settings change private build identity', () => {
    assert.notStrictEqual(
        modified.privateBuildId,
        result.privateBuildId
    );
});

test('Button threshold changes candidate eligibility', () => {
    for (const pool of Object.values(
        modified.privateData.bandTools.button.pools
    )) {
        assert.strictEqual(pool.length, 0);
    }
});

test('Button settings do not change other tools', () => {
    for (const key of [
        'overallRotation',
        'locationRotation',
        'onTheTable'
    ]) {
        assert.deepStrictEqual(
            modified.privateData.bandTools[key],
            priv.bandTools[key]
        );
    }
});

console.log('\n=== PUBLIC DATA PROJECTION ===');

test('Public archive passes recursive validation', () => {
    validatePublicData(pub);
});

const example = {
    title: 'Example',
    sourceInfo: 'Original annotation',
    nested: [{
        needsReview: true,
        reviewReasons: ['Example'],
        withheldReferences: ['Candidate'],
        playCount: 5
    }]
};

test('Projection removes only internal fields', () => {
    assert.deepStrictEqual(
        projectPublicData(example),
        {
            title: 'Example',
            sourceInfo: 'Original annotation',
            nested: [{ playCount: 5 }]
        }
    );
});

test('Projection preserves original objects', () => {
    assert.strictEqual(
        example.nested[0].needsReview,
        true
    );
});

test('Public validator rejects nested internal fields', () => {
    assert.throws(
        () => validatePublicData(example),
        /Internal field/
    );
});

test('Private review queue reconciles', () => {
    assert.strictEqual(
        priv.manager.reviews.reviews.length,
        result.summary.reviews
    );
});

test('Private diagnostic collections retained', () => {
    assert(
        Array.isArray(
            priv.manager.diagnostics.performances
        )
    );

    assert(
        Array.isArray(
            priv.manager.diagnostics.musicalEntries
        )
    );
});

test('Source inputs remain unchanged', () => {
    assert.strictEqual(
        JSON.stringify(inputs),
        originalInputs
    );
});

console.log('\n==============================');
console.log('INTEGRATED ENGINE VALIDATION');
console.log('Passed: ' + passed);
console.log('Failed: ' + failed);
console.log('Total:  ' + (passed + failed));
console.log('==============================');

if (failed) process.exitCode = 1;
