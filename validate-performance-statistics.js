const assert = require('assert');

const { buildPerformanceStatistics } =
    require('./build-performance-statistics');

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

function makeShow(setDefinitions, showId = 'test-show') {
    return {
        showId,
        showIndex: 0,
        eventDate: '01-01-2026',
        chronologicalDate: '2026-01-01',
        venue: {
            name: 'Test Venue',
            city: { name: 'Test City' }
        },
        sets: setDefinitions.map((definitions, setIndex) => ({
            setIndex,
            entries: definitions.map((definition, entryIndex) => {
                const [title, connected, category = 'original',
                    unfinished = false, incomplete = false] =
                    definition;

                const full = ['original', 'cover']
                    .includes(category);

                return {
                    entryId: `${showId}:${setIndex}:${entryIndex}`,
                    setIndex,
                    entryIndex,
                    title,
                    sourceTitle: title,
                    sourceInfo: '',
                    identityKey: title.toLowerCase(),
                    category,
                    unfinished,
                    incomplete,
                    eligibility: {
                        fullPerformance: full
                    },
                    transition: {
                        eligible: Boolean(connected),
                        targetEntryId: connected
                            ? `${showId}:${setIndex}:${entryIndex + 1}`
                            : null
                    }
                };
            })
        }))
    };
}

function check(sets, plays, splits, reviews) {
    const result = buildPerformanceStatistics([
        makeShow(sets)
    ]);

    const song = result.songs.find(
        s => s.identityKey === 'a'
    );

    assert.strictEqual(song.playCount, plays);
    assert.strictEqual(song.totalSplits, splits);
    assert.strictEqual(song.reviewCount, reviews);
}

console.log('\n=== PERFORMANCE COUNTING RULES ===');

test('Ordinary performance', () => {
    check([[['A'], ['B'], ['C']]], 1, 0, 0);
});

test('Connected sandwich', () => {
    check([[['A', true], ['B', true], ['A']]], 1, 1, 0);
});

test('Multiple splits', () => {
    check([[
        ['A', true], ['B', true], ['A', true],
        ['C', true], ['A']
    ]], 1, 2, 0);
});

test('Disconnected repeat requires review', () => {
    check([[['A'], ['B'], ['A']]], 1, 0, 1);
});

test('Broken transition chain requires review', () => {
    check([[['A', true], ['B'], ['A']]], 1, 0, 1);
});

test('Cross-set repeat requires review', () => {
    check([[['A']], [['A']]], 1, 0, 1);
});

test('Reprise remains independent', () => {
    check([[
        ['A', true], ['B', true], ['A Reprise']
    ]], 1, 0, 0);
});

test('Consecutive repeats require review', () => {
    check([[['A', true], ['A']]], 1, 0, 1);
});

test('Standalone jam can connect a split', () => {
    check([[
        ['A', true], ['Jam', true, 'jam'], ['A']
    ]], 1, 1, 0);
});

test('Confirmed split and questionable return coexist', () => {
    check([[
        ['A', true], ['B', true], ['A'],
        ['C'], ['A']
    ]], 1, 1, 1);
});

test('Unfinished and incomplete retain play credit', () => {
    check([[
        ['A', false, 'original', true, true]
    ]], 1, 0, 0);
});

test('Separate shows receive separate play credit', () => {
    const result = buildPerformanceStatistics([
        makeShow([[['A']]], 'show-one'),
        makeShow([[['A']]], 'show-two')
    ]);

    assert.strictEqual(result.summary.playCount, 2);
    assert.strictEqual(result.summary.totalSplits, 0);
});

test('Jams and teases do not receive full play credit', () => {
    const result = buildPerformanceStatistics([
        makeShow([[
            ['A', false, 'jam'],
            ['B', false, 'tease'],
            ['C', false, 'other'],
            ['D', false, 'unresolved']
        ]])
    ]);

    assert.strictEqual(result.summary.playCount, 0);
});

console.log('\n=== ARCHIVE INTEGRITY ===');

const { shows } = require('./database/musical-events.json');
const result = buildPerformanceStatistics(shows);

test('All full performance segments accounted for', () => {
    const expected = shows.flatMap(s => s.sets)
        .flatMap(s => s.entries)
        .filter(e => e.eligibility.fullPerformance).length;

    assert.strictEqual(result.summary.segmentCount, expected);
});

test('Every song/show combination is unique', () => {
    const ids = result.performances.map(p => p.performanceId);
    assert.strictEqual(new Set(ids).size, ids.length);
});

test('Every additional segment is explained', () => {
    for (const p of result.performances) {
        assert.strictEqual(
            p.segmentCount,
            1 + p.totalSplits + p.unconfirmedReturns.length
        );
    }
});

test('Song totals reconcile with performance totals', () => {
    for (const field of ['playCount', 'segmentCount', 'totalSplits']) {
        assert.strictEqual(
            result.songs.reduce((n, s) => n + s[field], 0),
            result.summary[field]
        );
    }
});

test('Every questionable performance has a review', () => {
    assert.strictEqual(
        result.performances.filter(p => p.needsReview).length,
        result.reviews.length
    );
});

test('Every full performance entry is credited exactly once', () => {
    const expected = shows.flatMap(s => s.sets)
        .flatMap(s => s.entries)
        .filter(e => e.eligibility.fullPerformance)
        .map(e => e.entryId).sort();

    const actual = result.performances
        .flatMap(p => p.segmentEntryIds).sort();

    assert.deepStrictEqual(actual, expected);
});

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
