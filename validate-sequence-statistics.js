const assert = require('assert');

const { buildPairingStatistics } =
    require('./build-pairing-statistics');

const { buildSequenceStatistics } =
    require('./build-sequence-statistics');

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

function fixture(setSpecs) {
    return [{
        showId: 'test-show',
        showIndex: 0,
        eventDate: '01-01-2026',
        chronologicalDate: '2026-01-01',
        venue: { name: 'Test Venue' },
        sets: setSpecs.map((spec, setIndex) => ({
            setIndex,
            encore: false,
            entries: spec.map((item, i) => {
                const [title, type, category = 'original'] =
                    item;

                const musical =
                    category !== 'other' &&
                    category !== 'unresolved';

                const connected =
                    type === 'stop-start' ||
                    type === 'jammed-through';

                let target = i + 1;

                while (
                    target < spec.length &&
                    spec[target][2] === 'other'
                ) {
                    target++;
                }

                return {
                    entryId: `${setIndex}:${i}`,
                    setIndex,
                    entryIndex: i,
                    title,
                    identityKey: musical
                        ? title.toLowerCase()
                        : null,
                    category,
                    eligibility: {
                        musicalEntry: musical,
                        fullPerformance:
                            category === 'original' ||
                            category === 'cover'
                    },
                    transition: {
                        type: type || 'none',
                        eligible:
                            connected &&
                            target < spec.length,
                        targetEntryId:
                            connected &&
                            target < spec.length
                                ? `${setIndex}:${target}`
                                : null,
                        markers: connected
                            ? [type === 'stop-start'
                                ? '>' : '->']
                            : type === 'unresolved'
                                ? ['>', '->']
                                : [],
                        reviewReasons:
                            type === 'unresolved'
                                ? ['ambiguous-transition']
                                : []
                    }
                };
            })
        }))
    }];
}

function analyze(spec) {
    const shows = fixture(spec);
    const pairings = buildPairingStatistics(shows);
    const sequences =
        buildSequenceStatistics(shows, pairings);

    return { pairings, sequences };
}

const J = 'jammed-through';
const S = 'stop-start';

console.log('\n=== PAIRING RULES ===');

test('Ordinary adjacent entries receive pairing credit', () => {
    const r = analyze([[['A'], ['B']]]);

    assert.strictEqual(
        r.pairings.summary.ordinaryPairings, 1
    );
});

test('Stop-start and jammed-through remain distinct', () => {
    const r = analyze([[['A', S], ['B', J], ['C']]]);

    assert.strictEqual(
        r.pairings.summary.stopStartSegues, 1
    );

    assert.strictEqual(
        r.pairings.summary.jammedThroughSegues, 1
    );
});

test('Pairings are directional', () => {
    const r = analyze([[['A', J], ['B', J], ['A']]]);

    assert.strictEqual(
        r.pairings.summary.uniquePairings, 2
    );
});

test('No pairing across set breaks', () => {
    const r = analyze([[['A']], [['B']]]);

    assert.strictEqual(
        r.pairings.summary.totalPairings, 0
    );
});

test('Nonmusical entries ignored', () => {
    const r = analyze([[
        ['A', J],
        ['Announcement', null, 'other'],
        ['B']
    ]]);

    assert.strictEqual(
        r.pairings.summary.totalSegues, 1
    );
});

test('Unresolved musical entries interrupt adjacency', () => {
    const r = analyze([[
        ['A'],
        ['Unknown', null, 'unresolved'],
        ['B']
    ]]);

    assert.strictEqual(
        r.pairings.summary.totalPairings, 0
    );
});

test('Ambiguous transitions receive no segue credit', () => {
    const r = analyze([[
        ['A', 'unresolved'], ['B']
    ]]);

    assert.strictEqual(
        r.pairings.summary.totalPairings, 1
    );

    assert.strictEqual(
        r.pairings.summary.totalSegues, 0
    );

    assert.strictEqual(
        r.pairings.summary.unresolvedTransitions, 1
    );
});

test('Standalone jams participate in pairings', () => {
    const r = analyze([[
        ['A', J],
        ['B jam', J, 'jam'],
        ['C']
    ]]);

    assert.strictEqual(
        r.pairings.summary.totalSegues, 2
    );
});

test('Repeated pairing counts differ from show counts', () => {
    const r = analyze([[
        ['A'], ['B'], ['A'], ['B']
    ]]);

    const p = r.pairings.pairings.find(
        p => p.fromTitle === 'A' &&
            p.toTitle === 'B'
    );

    assert.strictEqual(p.count, 2);
    assert.strictEqual(p.showCount, 1);
});

console.log('\n=== SANDWICH RULES ===');

test('Simple connected sandwich', () => {
    const r = analyze([[
        ['A', J], ['B', S], ['A']
    ]]);

    assert.strictEqual(
        r.sequences.summary.simpleSandwiches, 1
    );
});

test('Extended connected sandwich', () => {
    const r = analyze([[
        ['A', J], ['B', J], ['C', S], ['A']
    ]]);

    assert.strictEqual(
        r.sequences.summary.extendedSandwiches, 1
    );
});

test('Multiple consecutive returns count independently', () => {
    const r = analyze([[
        ['A', J], ['B', J], ['A', S],
        ['C', J], ['A']
    ]]);

    assert.strictEqual(
        r.sequences.summary.totalSandwiches, 2
    );
});

test('Ordinary transition invalidates sandwich', () => {
    const r = analyze([[
        ['A', J], ['B'], ['A']
    ]]);

    assert.strictEqual(
        r.sequences.summary.totalSandwiches, 0
    );
});

test('Reprise is an independent identity', () => {
    const r = analyze([[
        ['A', J], ['B', J], ['A Reprise']
    ]]);

    assert.strictEqual(
        r.sequences.summary.totalSandwiches, 0
    );
});

test('Nested sandwiches count independently', () => {
    const r = analyze([[
        ['A', J], ['B', J], ['C', J],
        ['B', J], ['A']
    ]]);

    assert.strictEqual(
        r.sequences.summary.totalSandwiches, 2
    );
});

test('Standalone jam allowed inside sandwich', () => {
    const r = analyze([[
        ['A', J], ['B jam', J, 'jam'], ['A']
    ]]);

    assert.strictEqual(
        r.sequences.summary.totalSandwiches, 1
    );
});

test('Standalone jams cannot form sandwich endpoints', () => {
    const r = analyze([[
        ['Jam', J, 'jam'],
        ['A', J],
        ['Jam', null, 'jam']
    ]]);

    assert.strictEqual(
        r.sequences.summary.totalSandwiches, 0
    );
});

test('Consecutive identical entries are not sandwiches', () => {
    const r = analyze([[
        ['A', J], ['A']
    ]]);

    assert.strictEqual(
        r.sequences.summary.totalSandwiches, 0
    );
});

console.log('\n=== RECURRING SEQUENCE RULES ===');

test('Single occurrence excluded from recurring sequences', () => {
    const r = analyze([[
        ['A', J], ['B', J], ['C']
    ]]);

    assert.strictEqual(
        r.sequences.summary.recurringSequences, 0
    );
});

test('Repeated ordinary sequence receives credit', () => {
    const r = analyze([
        [['A'], ['B'], ['C']],
        [['A'], ['B'], ['C']]
    ]);

    assert.strictEqual(
        r.sequences.summary.recurringSequences, 1
    );

    assert.strictEqual(
        r.sequences.summary.recurringConnectedSequences, 0
    );
});

test('Repeated connected sequence receives segue credit', () => {
    const r = analyze([
        [['A', J], ['B', S], ['C']],
        [['A', S], ['B', J], ['C']]
    ]);

    assert.strictEqual(
        r.sequences.summary.recurringConnectedSequences, 1
    );
});

test('Long sequences retain recurring subsequences', () => {
    const r = analyze([
        [['A', J], ['B', J], ['C', J], ['D']],
        [['A', J], ['B', J], ['C', J], ['D']]
    ]);

    assert.strictEqual(
        r.sequences.summary.recurringSequences, 3
    );

    assert.strictEqual(
        r.sequences.summary.longestRecurringSequence, 4
    );
});

test('Fully jammed sequences distinguished', () => {
    const r = analyze([
        [['A', J], ['B', J], ['C']],
        [['A', J], ['B', J], ['C']]
    ]);

    assert.strictEqual(
        r.sequences.summary.recurringJammedThroughSequences,
        1
    );
});

console.log('\n=== ARCHIVE INTEGRITY ===');

const { shows } =
    require('./database/musical-events.json');

const pairings = buildPairingStatistics(shows);
const sequences = buildSequenceStatistics(shows, pairings);
const performances = buildPerformanceStatistics(shows);

const entries = shows.flatMap(s => s.sets)
    .flatMap(s => s.entries);

const entryIndex = new Map(
    entries.map(e => [e.entryId, e])
);

test('Confirmed segues reconcile with musical engine', () => {
    assert.strictEqual(
        pairings.summary.totalSegues,
        entries.filter(e => e.transition.eligible).length
    );
});

test('All pairing categories reconcile', () => {
    const s = pairings.summary;

    assert.strictEqual(
        s.ordinaryPairings +
        s.stopStartSegues +
        s.jammedThroughSegues +
        s.unresolvedTransitions,
        s.totalPairings
    );
});

test('All pairing occurrences are unique', () => {
    assert.strictEqual(
        new Set(pairings.occurrences.map(
            p => p.occurrenceId
        )).size,
        pairings.occurrences.length
    );
});

test('Pairing group totals reconcile', () => {
    assert.strictEqual(
        pairings.pairings.reduce(
            (n, p) => n + p.count, 0
        ),
        pairings.summary.totalPairings
    );
});

test('All pairing endpoints are eligible musical entries', () => {
    for (const p of pairings.occurrences) {
        assert(
            entryIndex.get(p.fromEntryId)
                .eligibility.musicalEntry
        );

        assert(
            entryIndex.get(p.toEntryId)
                .eligibility.musicalEntry
        );
    }
});

test('No confirmed segue has unresolved transition', () => {
    assert(pairings.occurrences.every(
        p => !p.connected || !p.needsReview
    ));
});

test('Sandwich totals reconcile', () => {
    const s = sequences.summary;

    assert.strictEqual(
        s.simpleSandwiches + s.extendedSandwiches,
        s.totalSandwiches
    );

    assert.strictEqual(
        sequences.sandwiches.reduce(
            (n, s) => n + s.count, 0
        ),
        s.totalSandwiches
    );
});

test('All sandwiches have identical endpoint identities', () => {
    for (const s of sequences.sandwichOccurrences) {
        assert.strictEqual(
            s.identityKeys[0],
            s.identityKeys[s.identityKeys.length - 1]
        );

        assert(s.connected);
        assert(s.length >= 3);
    }
});

test('Sandwiches match confirmed split endpoints', () => {
    const splitKeys = performances.performances
        .flatMap(p => p.splits)
        .map(s => JSON.stringify([
            s.fromEntryId, s.toEntryId
        ]))
        .sort();

    const sandwichKeys = sequences.sandwichOccurrences
        .map(s => JSON.stringify([
            s.entryIds[0],
            s.entryIds[s.entryIds.length - 1]
        ]))
        .sort();

    assert.deepStrictEqual(sandwichKeys, splitKeys);
});

test('Every recurring sequence has multiple occurrences', () => {
    assert(sequences.sequences.every(
        s => s.count >= 2 && s.length >= 3
    ));
});

test('Sequence history counts reconcile', () => {
    for (const s of sequences.sequences) {
        assert.strictEqual(s.count, s.history.length);

        assert.strictEqual(
            s.connectedCount,
            s.history.filter(h => h.connected).length
        );

        assert.strictEqual(
            s.fullyJammedThroughCount,
            s.history.filter(
                h => h.fullyJammedThrough
            ).length
        );
    }
});

test('Pairing statistics deterministic', () => {
    assert.deepStrictEqual(
        buildPairingStatistics(shows),
        pairings
    );
});

test('Sequence statistics deterministic', () => {
    assert.deepStrictEqual(
        buildSequenceStatistics(shows, pairings),
        sequences
    );
});

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
