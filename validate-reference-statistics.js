const assert = require('assert');

const { buildReferenceStatistics } =
    require('./build-reference-statistics');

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

function fixture(entries) {
    return [{
        showId: 'test-show',
        showIndex: 0,
        eventDate: '01-01-2026',
        chronologicalDate: '2026-01-01',
        venue: { name: 'Test Venue' },
        sets: [{
            setIndex: 0,
            entries: entries.map((entry, i) => ({
                entryId: 'entry-' + i,
                setIndex: 0,
                entryIndex: i,
                title: 'Host Song',
                identityKey: 'host song',
                category: 'original',
                eligibility: {
                    standaloneMusicalEntry: false
                },
                references: [],
                ...entry
            }))
        }]
    }];
}

function reference(title, type, id = 'ref-1') {
    return {
        referenceId: id,
        title,
        identityKey: title.toLowerCase(),
        type
    };
}

console.log('\n=== REFERENCE COUNTING RULES ===');

test('Embedded jam receives one jam credit', () => {
    const r = buildReferenceStatistics(fixture([{
        references: [reference('A', 'jam')]
    }]));

    assert.strictEqual(r.summary.totalJams, 1);
    assert.strictEqual(r.summary.embeddedJams, 1);
});

test('Standalone named jam credits parent identity', () => {
    const r = buildReferenceStatistics(fixture([{
        title: 'A jam',
        identityKey: 'a jam',
        parentTitle: 'A',
        parentIdentityKey: 'a',
        category: 'jam',
        subtype: 'named',
        eligibility: {
            standaloneMusicalEntry: true
        }
    }]));

    assert.strictEqual(r.songs[0].identityKey, 'a');
    assert.strictEqual(r.songs[0].standaloneJamCount, 1);
});

test('Standalone and embedded jams combine', () => {
    const r = buildReferenceStatistics(fixture([
        {
            title: 'A jam',
            identityKey: 'a jam',
            parentTitle: 'A',
            parentIdentityKey: 'a',
            category: 'jam',
            eligibility: {
                standaloneMusicalEntry: true
            }
        },
        {
            references: [reference('A', 'jam')]
        }
    ]));

    assert.strictEqual(r.songs[0].jamCount, 2);
    assert.strictEqual(r.songs[0].standaloneJamCount, 1);
    assert.strictEqual(r.songs[0].embeddedJamCount, 1);
    assert.strictEqual(r.summary.jamDebuts, 1);
});

test('Generic jam counts but produces no named debut', () => {
    const r = buildReferenceStatistics(fixture([{
        title: 'Jam',
        identityKey: 'jam',
        category: 'jam',
        subtype: 'generic',
        eligibility: {
            standaloneMusicalEntry: true
        }
    }]));

    assert.strictEqual(r.summary.genericJams, 1);
    assert.strictEqual(r.summary.totalJams, 1);
    assert.strictEqual(r.summary.jamDebuts, 0);
});

test('All five tease subtypes receive separate credit', () => {
    const types = [
        'tease', 'quote', 'excerpt', 'fakeout', 'ending'
    ];

    const r = buildReferenceStatistics(fixture([{
        references: types.map(
            (type, i) => reference('A', type, 'ref-' + i)
        )
    }]));

    assert.strictEqual(r.summary.totalTeases, 5);
    assert.strictEqual(r.summary.teaseDebuts, 1);

    for (const type of types) {
        assert.strictEqual(r.summary.teaseTypes[type], 1);
    }
});

test('Jam and tease debuts remain independent', () => {
    const r = buildReferenceStatistics(fixture([{
        references: [
            reference('A', 'jam', 'ref-1'),
            reference('A', 'tease', 'ref-2')
        ]
    }]));

    assert.strictEqual(r.summary.jamDebuts, 1);
    assert.strictEqual(r.summary.teaseDebuts, 1);
});

test('Repeated references do not create repeated debuts', () => {
    const r = buildReferenceStatistics(fixture([
        { references: [reference('A', 'tease', 'ref-1')] },
        { references: [reference('A', 'tease', 'ref-2')] }
    ]));

    assert.strictEqual(r.summary.totalTeases, 2);
    assert.strictEqual(r.summary.teaseDebuts, 1);
});

test('Multiple wording does not multiply credit', () => {
    const r = buildReferenceStatistics(fixture([{
        sourceInfo: 'w/ multiple A teases',
        references: [reference('A', 'tease')]
    }]));

    assert.strictEqual(r.summary.totalTeases, 1);
});

test('Host and referenced identities remain separate', () => {
    const r = buildReferenceStatistics(fixture([{
        references: [reference('A', 'jam')]
    }]));

    assert.strictEqual(r.songs[0].identityKey, 'a');
    assert.strictEqual(r.hosts[0].identityKey, 'host song');
    assert.strictEqual(r.hosts[0].hostedJamCount, 1);
});

test('Unresolved host retains reference credit', () => {
    const r = buildReferenceStatistics(fixture([{
        identityKey: null,
        category: 'unresolved',
        references: [reference('A', 'tease')]
    }]));

    assert.strictEqual(r.summary.totalTeases, 1);
    assert.strictEqual(r.hosts.length, 0);
});

test('Withheld references receive no credit', () => {
    const r = buildReferenceStatistics(fixture([{
        withheldReferences: [reference('A', 'jam')]
    }]));

    assert.strictEqual(r.occurrences.length, 0);
});

test('Reference-specific notes preserved', () => {
    const r = buildReferenceStatistics(fixture([{
        references: [{
            ...reference('A', 'quote'),
            notes: 'Alternative lyrics'
        }]
    }]));

    assert.strictEqual(
        r.occurrences[0].notes,
        'Alternative lyrics'
    );
});

test('References never receive full play or gap credit', () => {
    const r = buildReferenceStatistics(fixture([{
        references: [
            reference('A', 'jam', 'ref-1'),
            reference('B', 'tease', 'ref-2')
        ]
    }]));

    assert(r.occurrences.every(
        o => !o.fullPerformanceCredit && !o.songGapReset
    ));
});

console.log('\n=== ARCHIVE INTEGRITY ===');

const { shows } =
    require('./database/musical-events.json');

const performances = buildPerformanceStatistics(shows);
const result = buildReferenceStatistics(shows);

const entries = shows.flatMap(s => s.sets)
    .flatMap(s => s.entries);

const embedded = entries.flatMap(e => e.references || []);

const standalone = entries.filter(
    e => e.eligibility.standaloneMusicalEntry
);

test('All eligible references accounted for', () => {
    assert.strictEqual(
        result.occurrences.length,
        embedded.length + standalone.length
    );
});

test('Occurrence IDs are unique', () => {
    assert.strictEqual(
        new Set(result.occurrences.map(
            o => o.occurrenceId
        )).size,
        result.occurrences.length
    );
});

test('Jam and tease totals reconcile', () => {
    assert.strictEqual(
        result.summary.totalJams +
            result.summary.totalTeases,
        result.occurrences.length
    );
});

test('Standalone and embedded jam totals reconcile', () => {
    assert.strictEqual(
        result.summary.standaloneJams +
            result.summary.embeddedJams,
        result.summary.totalJams
    );
});

test('Standalone and embedded tease totals reconcile', () => {
    assert.strictEqual(
        result.summary.standaloneTeases +
            result.summary.embeddedTeases,
        result.summary.totalTeases
    );
});

test('Generic and named jam totals reconcile', () => {
    assert.strictEqual(
        result.summary.genericJams +
            result.summary.namedJams,
        result.summary.totalJams
    );
});

test('Tease subtype totals reconcile', () => {
    assert.strictEqual(
        Object.values(result.summary.teaseTypes)
            .reduce((n, count) => n + count, 0),
        result.summary.totalTeases
    );
});

test('Song reference histories reconcile', () => {
    assert.strictEqual(
        result.songs.reduce(
            (n, s) => n + s.jamCount + s.teaseCount, 0
        ),
        result.occurrences.length
    );
});

test('Host totals reconcile with identified embedded references', () => {
    assert.strictEqual(
        result.hosts.reduce(
            (n, h) => n +
                h.hostedJamCount + h.hostedTeaseCount, 0
        ),
        result.occurrences.filter(
            o => o.mode === 'embedded' &&
                o.hostIdentityKey
        ).length
    );
});

test('No duplicate jam or tease debuts', () => {
    assert.strictEqual(
        new Set(result.debuts.map(
            d => JSON.stringify([d.identityKey, d.group])
        )).size,
        result.debuts.length
    );
});

test('All named debuts match first recorded occurrence', () => {
    for (const debut of result.debuts) {
        const first = result.occurrences.find(
            o => o.identityKey === debut.identityKey &&
                o.group === debut.group
        );

        assert.strictEqual(
            debut.occurrenceId, first.occurrenceId
        );
    }
});

test('No withheld references credited', () => {
    const ids = new Set(
        result.occurrences.map(o => o.occurrenceId)
    );

    for (const entry of entries) {
        for (const ref of entry.withheldReferences || []) {
            if (ref.referenceId) {
                assert(!ids.has(ref.referenceId));
            }
        }
    }
});

test('Full performance counts remain independent', () => {
    assert.deepStrictEqual(
        buildPerformanceStatistics(shows),
        performances
    );

    assert(result.occurrences.every(
        o => !o.fullPerformanceCredit && !o.songGapReset
    ));
});

test('Reference statistics deterministic', () => {
    assert.deepStrictEqual(
        buildReferenceStatistics(shows),
        result
    );
});

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
