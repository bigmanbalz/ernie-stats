const fs = require('fs');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');

const { buildMusicalData } =
    require('./build-musical-data');

function validateMusicalDatabase() {

    function read(filename) {
        return JSON.parse(
            fs.readFileSync(
                path.join(__dirname, 'database', filename),
                'utf8'
            )
        );
    }

    const raw = read('ernie-data.json');
    const events = read('musical-events.json');
    const songs = read('song-identities.json');
    const queue = read('review-queue.json');

    const config = read('archive-overrides.json');
    const referenceOverrides =
        read('reference-overrides.json');
    const decisions = read('review-decisions.json');

    const rebuilt = buildMusicalData(
        raw,
        config,
        referenceOverrides,
        decisions
    );

    const rawIndex = new Map(
        raw.map(show => [show.id, show])
    );

    const entries = events.shows.flatMap(
        show => show.sets.flatMap(
            set => set.entries
        )
    );

    const references = entries.flatMap(
        entry => entry.references
    );

    const identityIndex = new Map(
        songs.identities.map(
            identity => [
                identity.identityKey,
                identity
            ]
        )
    );

    const expectedBuildId = crypto
        .createHash('sha256')
        .update(JSON.stringify(rebuilt))
        .digest('hex');

    let passed = 0;
    let total = 0;

    function test(name, fn) {

        total++;

        try {
            assert.ok(fn());
            passed++;
            console.log('PASS | ' + name);
        } catch (error) {
            console.log('FAIL | ' + name);
            console.log(error.message);
        }
    }

    console.log('=== DATABASE INTEGRITY ===');

    test(
        'All schema versions match',
        () =>
            events.schemaVersion === 1 &&
            songs.schemaVersion === 1 &&
            queue.schemaVersion === 1
    );

    test(
        'All three Build IDs match',
        () =>
            events.buildId === songs.buildId &&
            songs.buildId === queue.buildId
    );

    test(
        'Build ID matches fresh source processing',
        () => events.buildId === expectedBuildId
    );

    test(
        'All source shows preserved exactly once',
        () =>
            events.shows.length === raw.length &&
            new Set(
                events.shows.map(s => s.showId)
            ).size === raw.length &&
            events.shows.every(
                s => rawIndex.has(s.showId)
            )
    );

    test(
        'All source sets and entries preserved',
        () => events.shows.every(show => {

            const original =
                rawIndex.get(show.showId);

            const originalSets =
                original.sets?.set || [];

            return (
                show.sets.length ===
                    originalSets.length &&
                show.sets.every((set, i) =>
                    set.entries.length ===
                        (originalSets[i].song || [])
                            .length
                )
            );
        })
    );

    test(
        'Original entry content preserved exactly',
        () => entries.every(entry => {

            const original =
                rawIndex.get(entry.showId)
                    .sets.set[entry.setIndex]
                    .song[entry.entryIndex];

            return JSON.stringify(
                entry.sourceEntry
            ) === JSON.stringify(original);
        })
    );

    test(
        'Original titles and annotations preserved',
        () => entries.every(entry =>
            entry.sourceTitle ===
                entry.sourceEntry.name &&
            entry.sourceInfo ===
                (entry.sourceEntry.info || '')
        )
    );

    test(
        'Original show annotations preserved',
        () => events.shows.every(show =>
            show.sourceInfo ===
                (rawIndex.get(show.showId).info || '')
        )
    );

    test(
        'Original venue information preserved',
        () => events.shows.every(show =>
            JSON.stringify(show.venue) ===
            JSON.stringify(
                rawIndex.get(show.showId).venue
            )
        )
    );

    test(
        'All entry IDs unique',
        () =>
            new Set(
                entries.map(e => e.entryId)
            ).size === entries.length
    );

    test(
        'All reference IDs unique',
        () =>
            new Set(
                references.map(r => r.referenceId)
            ).size === references.length
    );

    test(
        'All identity keys unique',
        () =>
            identityIndex.size ===
                songs.identities.length
    );

    test(
        'Every musical entry has an identity',
        () => entries.every(entry =>
            !entry.eligibility.musicalEntry ||
            identityIndex.has(entry.identityKey)
        )
    );

    test(
        'All parent identity links valid',
        () => entries.every(entry =>
            !entry.parentIdentityKey ||
            identityIndex.has(
                entry.parentIdentityKey
            )
        )
    );

    test(
        'All embedded reference identities valid',
        () => references.every(reference =>
            identityIndex.has(reference.identityKey)
        )
    );

    test(
        'All relationship links valid',
        () => songs.identities.every(identity =>
            Object.values(identity.relationships)
                .flat()
                .every(key => identityIndex.has(key))
        )
    );

    console.log('\n=== MUSICAL CREDIT SAFEGUARDS ===');

    test(
        'Only originals and covers receive full play eligibility',
        () => entries.every(entry =>
            entry.eligibility.songPlayCredit ===
                ['original', 'cover']
                    .includes(entry.category)
        )
    );

    test(
        'Only full performances reset song gaps',
        () => entries.every(entry =>
            entry.eligibility.songGapReset ===
                ['original', 'cover']
                    .includes(entry.category)
        )
    );

    test(
        'Embedded references never receive full play credit',
        () => references.every(reference =>
            reference.fullPerformanceCredit === false
        )
    );

    test(
        'Non-musical and unresolved entries excluded',
        () => entries.every(entry =>
            !['other', 'unresolved']
                .includes(entry.category) ||
            !entry.eligibility.musicalEntry
        )
    );

    test(
        'Flagged transitions remain ineligible',
        () => entries.every(entry =>
            !entry.transition.reviewReasons.length ||
            !entry.transition.eligible
        )
    );

    test(
        'All documented shows count toward gaps',
        () => events.shows.every(show =>
            show.completeness.eligibility.songGaps
        )
    );

    test(
        'Missing and partial shows excluded from length statistics',
        () => events.shows.every(show =>
            show.completeness.eligibility
                .lengthStatistics ===
                (show.completeness.status ===
                    'complete')
        )
    );

    test(
        'Missing shows excluded from opener and closer statistics',
        () => events.shows.every(show =>
            show.completeness.status !== 'missing' ||
            (
                !show.completeness.eligibility
                    .openerStatistics &&
                !show.completeness.eligibility
                    .closerStatistics
            )
        )
    );

    console.log('\n=== CHRONOLOGY AND REVIEWS ===');

    test(
        'Shows in chronological order',
        () => events.shows.every((show, i) =>
            i === 0 ||
            show.chronologicalDate >=
                events.shows[i - 1].chronologicalDate
        )
    );

    test(
        'Show indexes match chronological positions',
        () => events.shows.every(
            (show, i) => show.showIndex === i
        )
    );

    test(
        'Confirmed same-day ordering preserved',
        () => Object.entries(
            config.sameDayOrder || {}
        ).every(([date, ids]) => {

            const actual = events.shows
                .filter(show =>
                    show.eventDate === date &&
                    ids.includes(show.showId)
                )
                .map(show => show.showId);

            return JSON.stringify(actual) ===
                JSON.stringify(ids);
        })
    );

    test(
        'Persistent review IDs unique',
        () =>
            queue.reviews.every(
                review => Boolean(review.persistentId)
            ) &&
            new Set(
                queue.reviews.map(
                    review => review.persistentId
                )
            ).size === queue.reviews.length
    );

    test(
        'Review summary matches saved records',
        () => {

            const categories = {};
            const statuses = {};

            for (const review of queue.reviews) {

                categories[review.category] =
                    (categories[review.category] || 0) + 1;

                statuses[review.status] =
                    (statuses[review.status] || 0) + 1;
            }

            assert.deepStrictEqual(
                categories,
                queue.summary.byCategory
            );

            assert.deepStrictEqual(
                statuses,
                queue.summary.byStatus
            );

            return queue.summary.total ===
                queue.reviews.length;
        }
    );

    test(
        'No unresolved publication blockers',
        () =>
            queue.publicationBlocked === false &&
            queue.reconciliation.unresolved === 0
    );

    console.log('\n=== REBUILD CONSISTENCY ===');

    test(
        'Saved musical events match fresh processing',
        () =>
            JSON.stringify(events.shows) ===
            JSON.stringify(rebuilt.shows)
    );

    test(
        'Saved identities match fresh processing',
        () =>
            JSON.stringify(songs.identities) ===
            JSON.stringify(rebuilt.identities)
    );

    test(
        'Saved review queue matches fresh processing',
        () => {

            const {
                schemaVersion,
                buildId,
                ...savedQueue
            } = queue;

            return JSON.stringify(savedQueue) ===
                JSON.stringify(rebuilt.reviewQueue);
        }
    );

    console.log('\n=== VALIDATED DATABASE TOTALS ===');

    console.log({
        shows: events.shows.length,
        sets: events.shows.reduce(
            (total, show) =>
                total + show.sets.length,
            0
        ),
        entries: entries.length,
        identities: songs.identities.length,
        embeddedReferences: references.length,
        withheldReferences: entries.reduce(
            (total, entry) =>
                total + entry.withheldReferences.length,
            0
        ),
        reviews: queue.reviews.length
    });

    console.log(
        '\nPassed:',
        passed + '/' + total
    );

    if (passed !== total) {
        throw new Error(
            'Musical database validation failed'
        );
    }

    console.log(
        'Musical database validation successful.'
    );
}

if (require.main === module) {
    validateMusicalDatabase();
}

module.exports = {
    validateMusicalDatabase
};
