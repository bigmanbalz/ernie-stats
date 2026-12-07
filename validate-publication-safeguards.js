const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const {
    readInputs,
    generateStatisticalDatabase
} = require('./generate-statistical-database');

const {
    acquirePublicationLock
} = require('./protect-database-publication');

const {
    validatePublicData
} = require('./project-public-data');

const root = fs.mkdtempSync(
    path.join(
        os.tmpdir(),
        'ernie-safeguards-test-'
    )
);

const inputs = readInputs();

let passed = 0;
let failed = 0;

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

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

function pointer() {
    return fs.readFileSync(
        path.join(root, 'current.json'),
        'utf8'
    );
}

function lockExists() {
    return fs.existsSync(
        path.join(root, '.publication.lock')
    );
}

try {

    console.log('=== BASELINE BUILD ===');

    const baseline =
        generateStatisticalDatabase({
            root,
            inputs
        });

    const originalPointer = pointer();

    test(
        'Successful generation releases lock',
        () => assert(!lockExists())
    );

    console.log('\n=== SOURCE PRESERVATION ===');

    test(
        'Unexpected show removal rejected',
        () => {
            const changed = clone(inputs);

            changed.sourceShows.pop();

            assert.throws(
                () =>
                    generateStatisticalDatabase({
                        root,
                        inputs: changed
                    }),
                /missing previously documented shows/
            );

            assert.strictEqual(
                pointer(),
                originalPointer
            );

            assert(!lockExists());
        }
    );

    test(
        'Erased documented setlist rejected',
        () => {
            const changed = clone(inputs);

            const show =
                changed.sourceShows.find(
                    s =>
                        (s.sets?.set || [])
                            .some(set =>
                                set.song?.length
                            )
                );

            assert(show);

            show.sets = { set: [] };

            assert.throws(
                () =>
                    generateStatisticalDatabase({
                        root,
                        inputs: changed
                    }),
                /previously populated setlists erased/
            );

            assert.strictEqual(
                pointer(),
                originalPointer
            );

            assert(!lockExists());
        }
    );

    test(
        'Ordinary source correction permitted',
        () => {
            const changed = clone(inputs);

            const show =
                changed.sourceShows.find(
                    s =>
                        (s.sets?.set || [])
                            .some(set =>
                                set.song?.length
                            )
                );

            assert(show);

            show.info =
                (show.info || '') +
                ' Validation correction.';

            const updated =
                generateStatisticalDatabase({
                    root,
                    inputs: changed
                });

            assert.strictEqual(
                updated.manifest.summary.shows,
                baseline.manifest.summary.shows
            );

            assert.notStrictEqual(
                updated.manifest.archiveBuildId,
                baseline.manifest.archiveBuildId
            );

            assert(!lockExists());
        }
    );

    generateStatisticalDatabase({
        root,
        inputs
    });

    console.log('\n=== CONCURRENT PUBLICATION ===');

    test(
        'Second publication rejected while locked',
        () => {
            const release =
                acquirePublicationLock(root);

            try {
                assert.throws(
                    () =>
                        generateStatisticalDatabase({
                            root,
                            inputs
                        }),
                    /Publication locked/
                );

                assert.strictEqual(
                    pointer(),
                    originalPointer
                );

                assert(lockExists());
            } finally {
                release();
            }

            assert(!lockExists());
        }
    );

    test(
        'Handled generation failure releases lock',
        () => {
            assert.throws(
                () =>
                    generateStatisticalDatabase({
                        root,
                        inputs,

                        beforeActivation() {
                            throw new Error(
                                'Validation failure'
                            );
                        }
                    }),
                /Validation failure/
            );

            assert(!lockExists());

            assert.strictEqual(
                pointer(),
                originalPointer
            );
        }
    );

    test(
        'Generation resumes after lock release',
        () => {
            generateStatisticalDatabase({
                root,
                inputs
            });

            assert.strictEqual(
                pointer(),
                originalPointer
            );

            assert(!lockExists());
        }
    );

    console.log('\n=== PUBLIC DATA BOUNDARY ===');

    test(
        'Every public file passes recursive audit',
        () => {
            for (const name of Object.keys(
                baseline.manifest.files
            )) {
                if (
                    !name.startsWith('public/')
                ) continue;

                const parsed = JSON.parse(
                    fs.readFileSync(
                        path.join(
                            baseline.destination,
                            name
                        ),
                        'utf8'
                    )
                );

                validatePublicData(
                    parsed, name
                );
            }
        }
    );

    test(
        'Private diagnostic file preserved',
        () => {
            const diagnostics = JSON.parse(
                fs.readFileSync(
                    path.join(
                        baseline.destination,
                        'private/manager/diagnostics.json'
                    ),
                    'utf8'
                )
            );

            assert(
                Array.isArray(
                    diagnostics.data.performances
                )
            );

            assert(
                Array.isArray(
                    diagnostics.data.musicalEntries
                )
            );

            assert.strictEqual(
                diagnostics.privateBuildId,
                baseline.manifest.privateBuildId
            );
        }
    );

    test(
        'Public source annotations retained',
        () => {
            const shows = JSON.parse(
                fs.readFileSync(
                    path.join(
                        baseline.destination,
                        'public/shows.json'
                    ),
                    'utf8'
                )
            ).data;

            assert(
                shows.some(show =>
                    show.sets.some(set =>
                        set.entries.some(entry =>
                            entry.sourceInfo
                        )
                    )
                )
            );
        }
    );

    test(
        'Statistical totals preserved',
        () => {
            const publicManifest = JSON.parse(
                fs.readFileSync(
                    path.join(
                        baseline.destination,
                        'public/manifest.json'
                    ),
                    'utf8'
                )
            );

            const {
                reviews,
                ...expected
            } = baseline.manifest.summary;

            assert.deepStrictEqual(
                publicManifest.data.summary,
                expected
            );
        }
    );

} finally {

    fs.rmSync(root, {
        recursive: true,
        force: true
    });

    console.log(
        '\nTemporary testing environment removed.'
    );
}

console.log('\n==============================');
console.log('PUBLICATION SAFEGUARDS');
console.log('Passed: ' + passed);
console.log('Failed: ' + failed);
console.log('Total:  ' + (passed + failed));
console.log('==============================');

if (failed) {
    process.exitCode = 1;
}
