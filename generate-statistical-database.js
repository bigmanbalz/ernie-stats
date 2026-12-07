const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const assert = require('assert');

const {
    validatePublicData
} = require('./project-public-data');

const {
    validateSourcePreservation,
    acquirePublicationLock
} = require('./protect-database-publication');

const { buildStatisticalData } =
    require('./build-statistical-data');

const defaultRoot = path.join(
    os.homedir(),
    '.ernie-archive-builds'
);

function checksum(value) {
    return crypto
        .createHash('sha256')
        .update(value)
        .digest('hex');
}

function readInputs(
    databaseDir = path.join(
        __dirname, 'database'
    )
) {
    function read(filename) {
        return JSON.parse(
            fs.readFileSync(
                path.join(
                    databaseDir, filename
                ),
                'utf8'
            )
        );
    }

    return {
        sourceShows:
            read('ernie-data.json'),

        archiveOverrides:
            read('archive-overrides.json'),

        referenceOverrides:
            read('reference-overrides.json'),

        reviewDecisions:
            read('review-decisions.json'),

        regionConfig:
            read('regions.json'),

        homeMarket:
            read('home-market.json'),

        songBankSettings:
            read('song-bank-settings.json')
    };
}

function locationFilename(location) {
    return checksum(
        JSON.stringify([
            location.type,
            location.locationKey
        ])
    ).slice(0, 24) + '.json';
}

function generateStatisticalDatabase(
    options = {}
) {
    const root = path.resolve(
        options.root || defaultRoot
    );

    const repo = path.resolve(__dirname);

    if (
        root === repo ||
        root.startsWith(repo + path.sep)
    ) {
        throw new Error(
            'Generated databases must remain ' +
            'outside the Git repository'
        );
    }

    fs.mkdirSync(root, {
        recursive: true,
        mode: 0o700
    });

    const realRoot = fs.realpathSync(root);
    const realRepo = fs.realpathSync(repo);

    if (
        realRoot === realRepo ||
        realRoot.startsWith(
            realRepo + path.sep
        )
    ) {
        throw new Error(
            'Unsafe database storage path'
        );
    }

    const release =
        acquirePublicationLock(realRoot);

    try {
        return generateLockedDatabase({
            ...options,
            root: realRoot
        });
    } finally {
        release();
    }
}

/**
 * Generate and activate a complete build.
 * Caller must hold the publication lock.
 */

function generateLockedDatabase(
    options
) {
    const root = path.resolve(
        options.root || defaultRoot
    );

    const repo = path.resolve(__dirname);

    if (
        root === repo ||
        root.startsWith(repo + path.sep)
    ) {
        throw new Error(
            'Generated databases must remain ' +
            'outside the Git repository'
        );
    }

    const inputs =
        options.inputs || readInputs();

    validateSourcePreservation(
        root,
        inputs.sourceShows
    );

    const result =
        buildStatisticalData(inputs);

    const buildsDir =
        path.join(root, 'builds');

    fs.mkdirSync(buildsDir, {
        recursive: true,
        mode: 0o700
    });

    const realRoot = fs.realpathSync(root);
    const realRepo = fs.realpathSync(repo);

    if (
        realRoot === realRepo ||
        realRoot.startsWith(
            realRepo + path.sep
        )
    ) {
        throw new Error(
            'Unsafe database storage path'
        );
    }

    const destination = path.join(
        buildsDir,
        result.buildId
    );

    const staging = fs.mkdtempSync(
        path.join(root, '.staging-')
    );

    const files = {};

    function write(relative, content) {

        assert(
            !Object.prototype.hasOwnProperty.call(
                files, relative
            ),
            'Duplicate output: ' + relative
        );

        const filename =
            path.join(staging, relative);

        fs.mkdirSync(
            path.dirname(filename),
            {
                recursive: true,
                mode: 0o700
            }
        );

        const data =
            JSON.stringify(content) + '\n';

        fs.writeFileSync(filename, data, {
            flag: 'wx',
            mode: 0o600
        });

        files[relative] = {
            bytes: Buffer.byteLength(data),
            sha256: checksum(data)
        };
    }

    function writePublic(relative, data) {
        validatePublicData(data, relative);

        write('public/' + relative, {
            schemaVersion: 1,
            archiveBuildId:
                result.archiveBuildId,
            data
        });
    }

    function writePrivate(relative, data) {
        write('private/' + relative, {
            schemaVersion: 1,
            archiveBuildId:
                result.archiveBuildId,
            privateBuildId:
                result.privateBuildId,
            data
        });
    }

    function writeLocations(
        prefix,
        collection,
        writer
    ) {
        const index = {};

        for (const group of [
            'venues',
            'cities',
            'states',
            'regions'
        ]) {
            index[group] = [];

            for (const location of
                collection[group] || []
            ) {
                const filename =
                    locationFilename(location);

                const relative =
                    prefix + '/' +
                    group + '/' + filename;

                writer(relative, location);

                index[group].push({
                    locationKey:
                        location.locationKey,

                    type: location.type,
                    name: location.name,
                    stateCode:
                        location.stateCode,

                    showCount:
                        location.showCount ??
                        location.coverage
                            ?.totalShows ??
                        location.coverage
                            ?.totalVisits ??
                        null,

                    file: relative
                });
            }
        }

        writer(
            prefix + '/index.json',
            index
        );
    }

    function verify(directory, manifest) {

        for (const [relative, expected] of
            Object.entries(manifest.files)
        ) {
            const data = fs.readFileSync(
                path.join(directory, relative)
            );

            assert.strictEqual(
                data.length,
                expected.bytes,
                'Size mismatch: ' + relative
            );

            assert.strictEqual(
                checksum(data),
                expected.sha256,
                'Checksum mismatch: ' + relative
            );

            const parsed =
                JSON.parse(data.toString('utf8'));

            if (
                relative.startsWith('public/')
            ) {
                validatePublicData(
                    parsed, relative
                );
            }

            assert.strictEqual(
                parsed.archiveBuildId,
                manifest.archiveBuildId,
                'Archive identity mismatch'
            );

            if (
                relative.startsWith('private/')
            ) {
                assert.strictEqual(
                    parsed.privateBuildId,
                    manifest.privateBuildId
                );
            }
        }
    }

    let pointerTemporary = null;

    try {
        const pub = result.publicData;
        const priv = result.privateData;
        const stats = pub.statistics;

        // PUBLIC ARCHIVE

        writePublic(
            'shows.json',
            pub.shows
        );

        writePublic(
            'identities.json',
            pub.identities
        );

        for (const [name, value] of
            Object.entries(stats)
        ) {
            if ([
                'annual',
                'locations',
                'regions',
                'locationReferences'
            ].includes(name)) {
                continue;
            }

            writePublic(
                'statistics/' + name + '.json',
                value
            );
        }

        const annualIndex = [];

        for (const year of stats.annual.years) {
            const relative =
                'annual/' + year.year + '.json';

            writePublic(relative, year);

            annualIndex.push({
                year: year.year,
                summary: year.summary,
                file: relative
            });
        }

        writePublic(
            'annual/index.json',
            annualIndex
        );

        writeLocations(
            'locations',
            {
                venues: stats.locations.venues,
                cities: stats.locations.cities,
                states: stats.locations.states,
                regions: stats.regions.regions
            },
            writePublic
        );

        writeLocations(
            'location-references',
            stats.locationReferences,
            writePublic
        );

        writePublic(
            'locations/summary.json',
            {
                ...stats.locations.summary,
                regionalSummary:
                    stats.regions.summary
            }
        );

        // PRIVATE BAND TOOLS

        writePrivate(
            'settings.json',
            priv.settings
        );

        writePrivate(
            'band-tools/overall-rotation.json',
            priv.bandTools.overallRotation
        );

        writePrivate(
            'band-tools/on-the-table.json',
            priv.bandTools.onTheTable
        );

        writePrivate(
            'band-tools/button.json',
            priv.bandTools.button
        );

        writeLocations(
            'band-tools/location-rotation',
            priv.bandTools.locationRotation,
            writePrivate
        );

        writePrivate(
            'manager/reviews.json',
            priv.manager.reviews
        );

        writePrivate(
            'manager/diagnostics.json',
            priv.manager.diagnostics
        );

        writePrivate(
            'manager/configuration.json',
            {
                regionConfig:
                    priv.manager.regionConfig,

                homeMarket:
                    priv.manager.homeMarket
            }
        );

        // SEPARATE MANIFESTS

        function collectionIndex(prefix) {
            return Object.fromEntries(
                Object.entries(files)
                    .filter(([name]) =>
                        name.startsWith(prefix)
                    )
                    .map(([name, info]) => [
                        name.slice(prefix.length),
                        info
                    ])
            );
        }

        const {
            reviews,
            ...publicSummary
        } = result.summary;

        writePublic('manifest.json', {
            summary: publicSummary,
            files: collectionIndex('public/')
        });

        writePrivate('manifest.json', {
            summary: result.summary,
            files: collectionIndex('private/')
        });

        const manifest = {
            schemaVersion: 1,
            buildId: result.buildId,
            archiveBuildId:
                result.archiveBuildId,
            privateBuildId:
                result.privateBuildId,
            summary: result.summary,
            files
        };

        fs.writeFileSync(
            path.join(
                staging, 'build-manifest.json'
            ),
            JSON.stringify(manifest, null, 2) +
                '\n',
            {
                flag: 'wx',
                mode: 0o600
            }
        );

        // VERIFY EVERY STAGED FILE

        verify(staging, manifest);

        if (options.beforeActivation) {
            options.beforeActivation({
                staging,
                manifest
            });
        }

        // Recheck after the optional test hook.

        verify(staging, manifest);

        // STORE COMPLETE VERSION

        if (fs.existsSync(destination)) {

            const existing = JSON.parse(
                fs.readFileSync(
                    path.join(
                        destination,
                        'build-manifest.json'
                    ),
                    'utf8'
                )
            );

            assert.deepStrictEqual(
                existing,
                manifest,
                'Existing build manifest differs'
            );

            verify(destination, existing);

        } else {

            fs.renameSync(
                staging,
                destination
            );
        }

        // ACTIVATE WITH ONE ATOMIC RENAME

        const pointer = {
            schemaVersion: 1,
            buildId: result.buildId,
            archiveBuildId:
                result.archiveBuildId,
            privateBuildId:
                result.privateBuildId
        };

        pointerTemporary = path.join(
            root,
            '.current-' +
            crypto.randomBytes(8)
                .toString('hex') +
            '.tmp'
        );

        fs.writeFileSync(
            pointerTemporary,
            JSON.stringify(pointer, null, 2) +
                '\n',
            {
                flag: 'wx',
                mode: 0o600
            }
        );

        fs.renameSync(
            pointerTemporary,
            path.join(root, 'current.json')
        );

        return {
            root,
            destination,
            manifest
        };

    } finally {

        if (fs.existsSync(staging)) {
            fs.rmSync(staging, {
                recursive: true,
                force: true
            });
        }

        if (
            pointerTemporary &&
            fs.existsSync(pointerTemporary)
        ) {
            fs.unlinkSync(pointerTemporary);
        }
    }
}

if (require.main === module) {

    console.time('Database generation');

    const result =
        generateStatisticalDatabase();

    console.timeEnd('Database generation');

    console.log('\n=== ACTIVE BUILD ===');
    console.log(result.manifest.buildId);

    console.log('\n=== ARCHIVE SUMMARY ===');
    console.table(result.manifest.summary);

    console.log('\n=== GENERATED FILES ===');

    for (const scope of [
        'public', 'private'
    ]) {
        const files = Object.entries(
            result.manifest.files
        ).filter(([name]) =>
            name.startsWith(scope + '/')
        );

        const bytes = files.reduce(
            (n, [, file]) => n + file.bytes,
            0
        );

        console.log(
            scope + ': ' +
            files.length + ' files | ' +
            (bytes / 1024 / 1024)
                .toFixed(2) +
            ' MB'
        );
    }

    console.log(
        '\nStorage:', result.root
    );

    console.log(
        'Version:', result.destination
    );

    console.log(
        '\nDatabase generation complete.'
    );

    console.log(
        'All generated files verified.'
    );

    console.log(
        'No live website files modified.'
    );
}

module.exports = {
    readInputs,
    generateStatisticalDatabase
};
