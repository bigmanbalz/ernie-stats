const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');

const {
    readInputs,
    generateStatisticalDatabase
} = require('./generate-statistical-database');

const root = fs.mkdtempSync(
    path.join(
        os.tmpdir(),
        'ernie-publication-test-'
    )
);

const inputs = readInputs();

let passed = 0;
let failed = 0;

function clone(value) {
    return JSON.parse(
        JSON.stringify(value)
    );
}

function test(name, fn) {
    try {
        fn();
        passed++;
        console.log('PASS | ' + name);
    } catch (error) {
        failed++;
        console.error('FAIL | ' + name);
        console.error(error.message);
    }
}

function pointer() {
    return fs.readFileSync(
        path.join(root, 'current.json'),
        'utf8'
    );
}

function checksum(data) {
    return crypto
        .createHash('sha256')
        .update(data)
        .digest('hex');
}

function verifyBuild(build) {
    for (const [relative, expected] of
        Object.entries(build.manifest.files)
    ) {
        const data = fs.readFileSync(
            path.join(
                build.destination,
                relative
            )
        );

        assert.strictEqual(
            data.length,
            expected.bytes
        );

        assert.strictEqual(
            checksum(data),
            expected.sha256
        );
    }
}

function assertNoStagingFiles() {
    const leftovers = fs.readdirSync(root)
        .filter(name =>
            name.startsWith('.staging-') ||
            name.startsWith('.current-')
        );

    assert.deepStrictEqual(leftovers, []);
}

try {

    console.log(
        '=== BASELINE PUBLICATION ==='
    );

    const baseline =
        generateStatisticalDatabase({
            root,
            inputs
        });

    const baselinePointer = pointer();

    test(
        'Complete baseline build activated',
        () => {
            assert.strictEqual(
                JSON.parse(pointer()).buildId,
                baseline.manifest.buildId
            );
        }
    );

    test(
        'Every baseline file independently verified',
        () => verifyBuild(baseline)
    );

    test(
        'Identical builds reuse existing version',
        () => {
            const repeat =
                generateStatisticalDatabase({
                    root,
                    inputs
                });

            assert.strictEqual(
                repeat.destination,
                baseline.destination
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );

            assert.strictEqual(
                fs.readdirSync(
                    path.join(root, 'builds')
                ).length,
                1
            );
        }
    );

    console.log(
        '\n=== FAILED UPDATE PROTECTION ==='
    );

    test(
        'Invalid settings preserve active build',
        () => {
            const changed = clone(inputs);

            changed.songBankSettings
                .button.minimumPlays = 0;

            assert.throws(() =>
                generateStatisticalDatabase({
                    root,
                    inputs: changed
                })
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );
        }
    );

    test(
        'Empty source archive rejected',
        () => {
            const changed = clone(inputs);

            changed.sourceShows = [];

            assert.throws(() =>
                generateStatisticalDatabase({
                    root,
                    inputs: changed
                })
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );
        }
    );

    test(
        'Duplicate source show rejected',
        () => {
            const changed = clone(inputs);

            changed.sourceShows.push(
                clone(changed.sourceShows[0])
            );

            assert.throws(() =>
                generateStatisticalDatabase({
                    root,
                    inputs: changed
                })
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );
        }
    );

    test(
        'Invalid region configuration rejected',
        () => {
            const changed = clone(inputs);

            changed.regionConfig.regions = [{
                id: 'invalid region id',
                name: 'Invalid Region',
                cities: []
            }];

            assert.throws(() =>
                generateStatisticalDatabase({
                    root,
                    inputs: changed
                })
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );
        }
    );

    const validChange = clone(inputs);

    validChange.songBankSettings
        .button.minimumPlays = 999;

    test(
        'Simulated interruption preserves active build',
        () => {
            assert.throws(
                () =>
                    generateStatisticalDatabase({
                        root,
                        inputs: validChange,

                        beforeActivation() {
                            throw new Error(
                                'Simulated interruption'
                            );
                        }
                    }),
                /Simulated interruption/
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );

            assertNoStagingFiles();
        }
    );

    test(
        'Corrupted staged file prevents activation',
        () => {
            assert.throws(
                () =>
                    generateStatisticalDatabase({
                        root,
                        inputs: validChange,

                        beforeActivation({
                            staging
                        }) {
                            fs.appendFileSync(
                                path.join(
                                    staging,
                                    'public/shows.json'
                                ),
                                'CORRUPTED'
                            );
                        }
                    }),
                /Size mismatch|Checksum mismatch/
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );

            assertNoStagingFiles();
        }
    );

    test(
        'Missing staged file prevents activation',
        () => {
            assert.throws(
                () =>
                    generateStatisticalDatabase({
                        root,
                        inputs: validChange,

                        beforeActivation({
                            staging
                        }) {
                            fs.unlinkSync(
                                path.join(
                                    staging,
                                    'private/settings.json'
                                )
                            );
                        }
                    }),
                /ENOENT/
            );

            assert.strictEqual(
                pointer(),
                baselinePointer
            );

            assertNoStagingFiles();
        }
    );

    test(
        'Failed updates leave baseline files intact',
        () => verifyBuild(baseline)
    );

    test(
        'Failed updates create no completed versions',
        () => {
            assert.strictEqual(
                fs.readdirSync(
                    path.join(root, 'builds')
                ).length,
                1
            );
        }
    );

    console.log(
        '\n=== SUCCESSFUL UPDATE ==='
    );

    const updated =
        generateStatisticalDatabase({
            root,
            inputs: validChange
        });

    test(
        'Valid settings change activates new build',
        () => {
            assert.notStrictEqual(
                updated.manifest.buildId,
                baseline.manifest.buildId
            );

            assert.strictEqual(
                JSON.parse(pointer()).buildId,
                updated.manifest.buildId
            );
        }
    );

    test(
        'Private update preserves archive identity',
        () => {
            assert.strictEqual(
                updated.manifest.archiveBuildId,
                baseline.manifest.archiveBuildId
            );

            assert.notStrictEqual(
                updated.manifest.privateBuildId,
                baseline.manifest.privateBuildId
            );
        }
    );

    test(
        'Every public file remains byte-identical',
        () => {
            const publicFiles = Object.keys(
                baseline.manifest.files
            ).filter(name =>
                name.startsWith('public/')
            );

            for (const name of publicFiles) {
                assert.deepStrictEqual(
                    updated.manifest.files[name],
                    baseline.manifest.files[name]
                );
            }
        }
    );

    test(
        'Previous successful version retained',
        () => {
            assert(
                fs.existsSync(
                    baseline.destination
                )
            );

            verifyBuild(baseline);
        }
    );

    test(
        'New version passes integrity verification',
        () => verifyBuild(updated)
    );

    test(
        'Previous version can be reactivated',
        () => {
            generateStatisticalDatabase({
                root,
                inputs
            });

            assert.strictEqual(
                pointer(),
                baselinePointer
            );
        }
    );

    console.log(
        '\n=== OUTPUT SEPARATION ==='
    );

    test(
        'Public manifest excludes private files',
        () => {
            const manifest = JSON.parse(
                fs.readFileSync(
                    path.join(
                        baseline.destination,
                        'public/manifest.json'
                    ),
                    'utf8'
                )
            );

            assert(
                !Object.keys(
                    manifest.data.files
                ).some(name =>
                    name.startsWith('private/') ||
                    name.startsWith('manager/') ||
                    name.startsWith('band-tools/')
                )
            );

            assert(
                !Object.prototype
                    .hasOwnProperty.call(
                        manifest.data.summary,
                        'reviews'
                    )
            );
        }
    );

    test(
        'Public files exclude private build ID',
        () => {
            for (const name of Object.keys(
                baseline.manifest.files
            )) {
                if (
                    !name.startsWith('public/')
                ) continue;

                const data = JSON.parse(
                    fs.readFileSync(
                        path.join(
                            baseline.destination,
                            name
                        ),
                        'utf8'
                    )
                );

                assert(
                    !Object.prototype
                        .hasOwnProperty.call(
                            data,
                            'privateBuildId'
                        )
                );
            }
        }
    );

    test(
        'Repository output destination rejected',
        () => {
            assert.throws(
                () =>
                    generateStatisticalDatabase({
                        root: path.join(
                            __dirname,
                            'unsafe-test-build'
                        ),
                        inputs
                    }),
                /outside the Git repository/
            );
        }
    );

    test(
        'No temporary publication files remain',
        assertNoStagingFiles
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
console.log('DATABASE PUBLICATION VALIDATION');
console.log('Passed: ' + passed);
console.log('Failed: ' + failed);
console.log('Total:  ' + (passed + failed));
console.log('==============================');

if (failed) {
    process.exitCode = 1;
}
