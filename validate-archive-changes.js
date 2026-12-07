const assert = require('assert');

const { readInputs } =
    require('./generate-statistical-database');

const { buildStatisticalData } =
    require('./build-statistical-data');

const inputs = readInputs();

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

const originalInputs = JSON.stringify(inputs);

const baseline = buildStatisticalData(inputs);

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

function stats(result) {
    return result.publicData.statistics;
}

function song(result, title) {
    const found = stats(result).gaps.songs.find(
        s => s.title === title
    );

    assert(found, 'Song not found: ' + title);

    return found;
}

function processedShow(result, id) {
    const found = result.publicData.shows.find(
        s => s.showId === id
    );

    assert(found, 'Show not found: ' + id);

    return found;
}

function sourceShow(id, data) {
    const found = data.sourceShows.find(
        s => s.id === id
    );

    assert(found, 'Source show not found: ' + id);

    return found;
}

function nextDate(date) {
    const [year, month, day] =
        date.split('-').map(Number);

    const next = new Date(
        Date.UTC(year, month - 1, day + 1)
    );

    return next.toISOString()
        .slice(0, 10)
        .split('-')
        .reverse()
        .join('-');
}

function rawSong(title) {
    return { name: title };
}

function setlist(titles) {
    return {
        set: [{
            song: titles.map(rawSong)
        }]
    };
}

const latest =
    baseline.publicData.shows[
        baseline.publicData.shows.length - 1
    ];

const template = sourceShow(
    latest.showId, inputs
);

const existingSong =
    stats(baseline).gaps.songs.find(
        s => s.title === 'Crescent Sun'
    );

assert(existingSong);

const debutTitle =
    'Archive Validation Debut';

const newShowId =
    'validation-new-show';

const newShow = clone(template);

newShow.id = newShowId;
newShow.versionId = 'validation-version-1';
newShow.eventDate =
    nextDate(latest.chronologicalDate);

newShow.info = '';

newShow.sets = setlist([
    existingSong.title,
    debutTitle
]);

console.log('=== NEW DOCUMENTED SHOW ===');

const addedInputs = clone(inputs);

addedInputs.sourceShows.push(newShow);

const added = buildStatisticalData(
    addedInputs
);

test('New show increases archive count', () => {
    assert.strictEqual(
        added.summary.shows,
        baseline.summary.shows + 1
    );
});

test('New setlist entries counted', () => {
    assert.strictEqual(
        added.summary.entries,
        baseline.summary.entries + 2
    );
});

test('Existing song receives one new play', () => {
    assert.strictEqual(
        song(added, existingSong.title).playCount,
        existingSong.playCount + 1
    );
});

test('Existing song current gap resets', () => {
    assert.strictEqual(
        song(added, existingSong.title).currentGap,
        0
    );
});

test('New song receives first full play', () => {
    assert.strictEqual(
        song(added, debutTitle).playCount,
        1
    );

    assert.strictEqual(
        song(added, debutTitle).currentGap,
        0
    );
});

test('True debut recorded at new show', () => {
    const debut = stats(added).positions.debuts
        .find(d => d.title === debutTitle);

    assert(debut);

    assert.strictEqual(
        debut.showId,
        newShowId
    );
});

test('Unplayed songs gain one current gap', () => {
    for (const old of stats(baseline).gaps.songs) {
        if (
            old.identityKey ===
            existingSong.identityKey
        ) continue;

        const updated =
            stats(added).gaps.songs.find(
                s =>
                    s.identityKey ===
                    old.identityKey
            );

        assert(updated);

        assert.strictEqual(
            updated.currentGap,
            old.currentGap + 1
        );
    }
});

test('New show positions calculated', () => {
    const positions =
        stats(added).positions.occurrences
            .filter(p => p.showId === newShowId);

    assert(
        positions.some(p =>
            p.type === 'showOpener' &&
            p.title === existingSong.title
        )
    );

    assert(
        positions.some(p =>
            p.type === 'showCloser' &&
            p.title === debutTitle
        )
    );
});

test('New show updates annual totals', () => {
    const year = Number(
        processedShow(added, newShowId)
            .chronologicalDate.slice(0, 4)
    );

    const oldYear =
        stats(baseline).annual.years.find(
            y => Number(y.year) === year
        );

    const newYear =
        stats(added).annual.years.find(
            y => Number(y.year) === year
        );

    assert(newYear);

    assert.strictEqual(
        newYear.summary.shows,
        (oldYear?.summary.shows || 0) + 1
    );

    assert.strictEqual(
        newYear.summary.totalPlays,
        (oldYear?.summary.totalPlays || 0) + 2
    );
});

test('Recently played song excluded from Button', () => {
    const pools =
        added.privateData.bandTools.button.pools;

    for (const pool of Object.values(pools)) {
        assert(
            !pool.some(s =>
                s.identityKey ===
                existingSong.identityKey
            )
        );
    }
});

test('New show changes archive identity', () => {
    assert.notStrictEqual(
        added.archiveBuildId,
        baseline.archiveBuildId
    );
});

console.log('\n=== NEW UNDOCUMENTED SHOW ===');

const missingInputs = clone(inputs);

const missingShow = clone(newShow);

missingShow.id = 'validation-missing-show';
missingShow.sets = { set: [] };

missingInputs.sourceShows.push(missingShow);

const missing = buildStatisticalData(
    missingInputs
);

test('Undocumented show increases show count', () => {
    assert.strictEqual(
        missing.summary.shows,
        baseline.summary.shows + 1
    );
});

test('Undocumented show adds no song plays', () => {
    assert.strictEqual(
        missing.summary.fullSongPlays,
        baseline.summary.fullSongPlays
    );
});

test('Undocumented show classified as missing', () => {
    assert.strictEqual(
        processedShow(missing, missingShow.id)
            .completeness.status,
        'missing'
    );
});

test('Undocumented show advances all song gaps', () => {
    const oldSongs = new Map(
        stats(baseline).gaps.songs.map(
            s => [s.identityKey, s]
        )
    );

    for (const updated of stats(missing).gaps.songs) {
        assert.strictEqual(
            updated.currentGap,
            oldSongs.get(updated.identityKey)
                .currentGap + 1
        );
    }
});

test('Undocumented show adds no positions', () => {
    assert(
        !stats(missing).positions.occurrences
            .some(p =>
                p.showId === missingShow.id
            )
    );
});

test('Missing show retained in rotation coverage', () => {
    assert.strictEqual(
        missing.privateData.bandTools
            .overallRotation.coverage
            .missingSetlistsInRotation,

        baseline.privateData.bandTools
            .overallRotation.coverage
            .missingSetlistsInRotation + 1
    );
});

console.log('\n=== HISTORICAL DOCUMENTATION ===');

const historicalInputs = clone(inputs);

const historicalShow =
    baseline.publicData.shows.find(
        s => s.completeness.status === 'missing'
    );

assert(historicalShow);

const historicalTitle =
    'Archive Validation Historical Debut';

sourceShow(
    historicalShow.showId,
    historicalInputs
).sets = setlist([historicalTitle]);

const historical =
    buildStatisticalData(historicalInputs);

test('Historical documentation preserves show count', () => {
    assert.strictEqual(
        historical.summary.shows,
        baseline.summary.shows
    );
});

test('Historical documentation adds one play', () => {
    assert.strictEqual(
        historical.summary.fullSongPlays,
        baseline.summary.fullSongPlays + 1
    );
});

test('Historical debut assigned original show date', () => {
    const debut =
        stats(historical).positions.debuts.find(
            d => d.title === historicalTitle
        );

    assert(debut);

    assert.strictEqual(
        debut.showId,
        historicalShow.showId
    );

    assert.strictEqual(
        debut.eventDate,
        historicalShow.eventDate
    );
});

test('Historical song receives chronological gap', () => {
    assert.strictEqual(
        song(historical, historicalTitle).currentGap,
        baseline.summary.shows -
            historicalShow.showIndex - 1
    );
});

test('Documented historical show becomes complete', () => {
    assert.strictEqual(
        processedShow(
            historical,
            historicalShow.showId
        ).completeness.status,
        'complete'
    );
});

console.log('\n=== HISTORICAL CORRECTION ===');

const correctedInputs = clone(addedInputs);

const correctedTitle =
    'Archive Validation Corrected Debut';

sourceShow(
    newShowId,
    correctedInputs
).sets.set[0].song[1].name = correctedTitle;

const corrected =
    buildStatisticalData(correctedInputs);

test('Correction preserves show and play totals', () => {
    assert.strictEqual(
        corrected.summary.shows,
        added.summary.shows
    );

    assert.strictEqual(
        corrected.summary.fullSongPlays,
        added.summary.fullSongPlays
    );
});

test('Incorrect song removed from statistics', () => {
    assert(
        !stats(corrected).gaps.songs.some(
            s => s.title === debutTitle
        )
    );
});

test('Corrected song receives full play credit', () => {
    assert.strictEqual(
        song(corrected, correctedTitle).playCount,
        1
    );
});

test('Corrected closer replaces original closer', () => {
    const closer =
        stats(corrected).positions.occurrences.find(
            p =>
                p.showId === newShowId &&
                p.type === 'showCloser'
        );

    assert(closer);

    assert.strictEqual(
        closer.title,
        correctedTitle
    );
});

test('Correction changes archive identity', () => {
    assert.notStrictEqual(
        corrected.archiveBuildId,
        added.archiveBuildId
    );
});

console.log('\n=== REGIONAL INTEGRATION ===');

const regionalInputs = clone(inputs);

regionalInputs.regionConfig.regions = [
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
];

const regional =
    buildStatisticalData(regionalInputs);

test('Configured regions generated', () => {
    assert.strictEqual(
        regional.summary.regions,
        2
    );
});

test('Regions do not change global play counts', () => {
    assert.deepStrictEqual(
        stats(regional).gaps,
        stats(baseline).gaps
    );
});

test('Regional histories contain unique visits', () => {
    for (const region of
        stats(regional).regions.regions
    ) {
        assert.strictEqual(
            new Set(region.showIds).size,
            region.showCount
        );
    }
});

test('Annual regional visit totals reconcile', () => {
    for (const region of
        stats(regional).regions.regions
    ) {
        let total = 0;

        for (const year of
            stats(regional).annual.years
        ) {
            const entry = year.regions.find(
                r =>
                    r.locationKey ===
                    region.locationKey
            );

            total += entry?.count || 0;
        }

        assert.strictEqual(
            total,
            region.showCount
        );
    }
});

test('Annual first regional visits reconcile', () => {
    for (const region of
        stats(regional).regions.regions
    ) {
        if (!region.showCount) continue;

        const firstVisits =
            stats(regional).annual.years.flatMap(
                y => y.regions
                    .filter(r =>
                        r.locationKey ===
                            region.locationKey &&
                        r.firstVisitedThisYear
                    )
                    .map(() => String(y.year))
            );

        assert.deepStrictEqual(
            firstVisits,
            [
                region.firstVisit
                    .chronologicalDate.slice(0, 4)
            ]
        );
    }
});

test('Regional reference histories available', () => {
    assert.strictEqual(
        stats(regional)
            .locationReferences.regions.length,
        2
    );
});

test('Regional Band Tools available', () => {
    assert.strictEqual(
        regional.privateData.bandTools
            .locationRotation.regions.length,
        2
    );
});

console.log('\n=== RESTORATION & PROTECTION ===');

test('Original source inputs remain unchanged', () => {
    assert.strictEqual(
        JSON.stringify(inputs),
        originalInputs
    );
});

test('Original archive reproduces identical build', () => {
    const restored =
        buildStatisticalData(inputs);

    assert.deepStrictEqual(
        restored,
        baseline
    );
});

console.log('\n==============================');
console.log('ARCHIVE CHANGE VALIDATION');
console.log('Passed: ' + passed);
console.log('Failed: ' + failed);
console.log('Total:  ' + (passed + failed));
console.log('==============================');

if (failed) {
    process.exitCode = 1;
}
