const assert = require('assert');

const { buildPositionStatistics } =
    require('./build-position-statistics');

const { buildPerformanceStatistics } =
    require('./build-performance-statistics');

const { buildGapStatistics } =
    require('./build-gap-statistics');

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

function fixture(definitions, options = {}) {
    const show = {
        showId: 'test-show',
        showIndex: 0,
        eventDate: '01-01-2026',
        chronologicalDate: '2026-01-01',
        venue: { name: 'Test Venue' },
        completeness: {
            status: options.status || 'complete',
            eligibility: {
                openerStatistics: options.opener ?? true,
                closerStatistics: options.closer ?? true
            }
        },
        sets: definitions.map((set, setIndex) => ({
            setIndex,
            encore: Boolean(set.encore),
            entries: set.entries.map((definition, entryIndex) => {
                const [title, category = 'original'] =
                    definition;

                return {
                    entryId: `test:${setIndex}:${entryIndex}`,
                    setIndex,
                    entryIndex,
                    title,
                    identityKey: title.toLowerCase(),
                    category,
                    eligibility: {
                        musicalEntry: [
                            'original', 'cover', 'jam', 'tease'
                        ].includes(category)
                    }
                };
            })
        }))
    };

    return buildPositionStatistics(
        [show], { performanceGaps: [] }
    );
}

function titles(result, type) {
    return result.occurrences
        .filter(r => r.type === type)
        .map(r => r.title);
}

console.log('\n=== POSITION RULES ===');

test('Ordinary show boundaries', () => {
    const r = fixture([{
        entries: [['A'], ['B'], ['C']]
    }]);

    assert.deepStrictEqual(titles(r, 'showOpener'), ['A']);
    assert.deepStrictEqual(titles(r, 'showCloser'), ['C']);
});

test('Multiple regular sets', () => {
    const r = fixture([
        { entries: [['A'], ['B']] },
        { entries: [['C'], ['D']] }
    ]);

    assert.deepStrictEqual(
        titles(r, 'setOpener'), ['A', 'C']
    );

    assert.deepStrictEqual(
        titles(r, 'setCloser'), ['B', 'D']
    );
});

test('Encore determines show closer', () => {
    const r = fixture([
        { entries: [['A'], ['B']] },
        { encore: true, entries: [['C'], ['D']] }
    ]);

    assert.deepStrictEqual(titles(r, 'showCloser'), ['D']);
});

test('Encore excluded from regular set positions', () => {
    const r = fixture([
        { entries: [['A'], ['B']] },
        { encore: true, entries: [['C'], ['D']] }
    ]);

    assert.deepStrictEqual(titles(r, 'setOpener'), ['A']);
    assert.deepStrictEqual(titles(r, 'setCloser'), ['B']);
});

test('All encore songs receive credit', () => {
    const r = fixture([
        { encore: true, entries: [['A'], ['B']] }
    ]);

    assert.deepStrictEqual(titles(r, 'encore'), ['A', 'B']);
});

test('Repeated encore segments counted once per set', () => {
    const r = fixture([
        { encore: true, entries: [['A'], ['B'], ['A']] }
    ]);

    assert.deepStrictEqual(titles(r, 'encore'), ['A', 'B']);
});

test('Nonmusical boundaries ignored', () => {
    const r = fixture([{
        entries: [
            ['Announcement', 'other'],
            ['A'], ['B'],
            ['Tape', 'other']
        ]
    }]);

    assert.deepStrictEqual(titles(r, 'showOpener'), ['A']);
    assert.deepStrictEqual(titles(r, 'showCloser'), ['B']);
});

test('Standalone jams and teases eligible', () => {
    const r = fixture([{
        entries: [
            ['Jam', 'jam'],
            ['A'],
            ['Tease', 'tease']
        ]
    }]);

    assert.deepStrictEqual(titles(r, 'showOpener'), ['Jam']);
    assert.deepStrictEqual(titles(r, 'showCloser'), ['Tease']);
});

test('Single-song set receives both positions', () => {
    const r = fixture([{ entries: [['A']] }]);

    assert.deepStrictEqual(titles(r, 'setOpener'), ['A']);
    assert.deepStrictEqual(titles(r, 'setCloser'), ['A']);
});

test('Empty sets receive no credit', () => {
    const r = fixture([{ entries: [] }]);
    assert.strictEqual(r.occurrences.length, 0);
});

test('Missing show receives no credit', () => {
    const r = fixture([], {
        status: 'missing',
        opener: false,
        closer: false
    });

    assert.strictEqual(r.occurrences.length, 0);
});

test('Unconfirmed partial boundaries excluded', () => {
    const r = fixture([{ entries: [['A'], ['B']] }], {
        status: 'partial',
        opener: false,
        closer: false
    });

    assert.strictEqual(r.occurrences.length, 0);
});

test('Confirmed partial opener receives credit', () => {
    const r = fixture([{ entries: [['A'], ['B']] }], {
        status: 'partial',
        opener: true,
        closer: false
    });

    assert.deepStrictEqual(titles(r, 'showOpener'), ['A']);
    assert.strictEqual(r.occurrences.length, 1);
});

test('Confirmed partial closer receives credit', () => {
    const r = fixture([{ entries: [['A'], ['B']] }], {
        status: 'partial',
        opener: false,
        closer: true
    });

    assert.deepStrictEqual(titles(r, 'showCloser'), ['B']);
    assert.strictEqual(r.occurrences.length, 1);
});

console.log('\n=== ARCHIVE INTEGRITY ===');

const { shows } =
    require('./database/musical-events.json');

const performances = buildPerformanceStatistics(shows);
const gaps = buildGapStatistics(shows, performances);
const result = buildPositionStatistics(shows, gaps);

const entryMap = new Map(
    shows.flatMap(s => s.sets)
        .flatMap(s => s.entries)
        .map(e => [e.entryId, e])
);

const showMap = new Map(
    shows.map(s => [s.showId, s])
);

test('All positional entries are eligible', () => {
    for (const r of result.occurrences) {
        assert(entryMap.get(r.entryId)
            .eligibility.musicalEntry);
    }
});

test('No regular set positions assigned to encores', () => {
    for (const r of result.occurrences) {
        if (!['setOpener', 'setCloser'].includes(r.type)) {
            continue;
        }

        assert(!showMap.get(r.showId)
            .sets[r.setIndex].encore);
    }
});

test('All encore credits originate in encore sets', () => {
    for (const r of result.occurrences) {
        if (r.type !== 'encore') continue;

        assert(showMap.get(r.showId)
            .sets[r.setIndex].encore);
    }
});

test('Song totals reconcile with occurrence totals', () => {
    for (const type of [
        'showOpener', 'showCloser',
        'setOpener', 'setCloser', 'encore'
    ]) {
        assert.strictEqual(
            result.songs.reduce(
                (n, s) => n + s.counts[type], 0
            ),
            result.summary[type]
        );
    }
});

test('Full song debut count matches performance engine', () => {
    assert.strictEqual(
        result.debuts.length,
        performances.songs.length
    );
});

test('Every debut matches first recorded performance', () => {
    const firstShows = new Map(
        gaps.songs.map(s => [
            s.identityKey, s.firstShowId
        ])
    );

    for (const debut of result.debuts) {
        assert.strictEqual(
            debut.showId,
            firstShows.get(debut.identityKey)
        );
    }
});

test('Every show has a positional statistics record', () => {
    assert.strictEqual(result.shows.length, shows.length);

    assert.strictEqual(
        new Set(result.shows.map(s => s.showId)).size,
        shows.length
    );
});

test('Show-level positions reconcile', () => {
    assert.strictEqual(
        result.shows.reduce(
            (n, s) => n + s.positions.length, 0
        ),
        result.occurrences.length
    );
});

test('Show-level debuts reconcile', () => {
    assert.strictEqual(
        result.shows.reduce(
            (n, s) => n + s.debuts.length, 0
        ),
        result.debuts.length
    );
});

test('Missing shows receive no positional credit', () => {
    for (const r of result.occurrences) {
        assert.notStrictEqual(
            showMap.get(r.showId).completeness.status,
            'missing'
        );
    }
});

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
