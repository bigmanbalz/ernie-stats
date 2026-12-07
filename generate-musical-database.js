const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { buildMusicalData } =
    require('./build-musical-data');

function generateMusicalDatabase() {

    const databaseDir =
        path.join(__dirname, 'database');

    function readJson(filename) {

        return JSON.parse(
            fs.readFileSync(
                path.join(databaseDir, filename),
                'utf8'
            )
        );
    }

    const shows =
        readJson('ernie-data.json');

    const config =
        readJson('archive-overrides.json');

    const referenceOverrides =
        readJson('reference-overrides.json');

    const decisionStorage =
        readJson('review-decisions.json');

    const result = buildMusicalData(
        shows,
        config,
        referenceOverrides,
        decisionStorage
    );

    if (result.reviewQueue.publicationBlocked) {
        throw new Error(
            'Publication blocked'
        );
    }

    const sourceEntryCount = shows.reduce(
        (total, show) =>
            total + (show.sets?.set || [])
                .reduce(
                    (count, set) =>
                        count + (set.song || []).length,
                    0
                ),
        0
    );

    const entries = result.shows.flatMap(
        show => show.sets.flatMap(
            set => set.entries
        )
    );

    if (
        result.shows.length !== shows.length ||
        entries.length !== sourceEntryCount
    ) {
        throw new Error(
            'Source preservation validation failed'
        );
    }

    const identityKeys = new Set(
        result.identities.map(
            identity => identity.identityKey
        )
    );

    if (
        identityKeys.size !==
        result.identities.length
    ) {
        throw new Error(
            'Duplicate song identities'
        );
    }

    for (const entry of entries) {

        for (const key of [
            entry.identityKey,
            entry.parentIdentityKey,
            ...entry.references.map(
                ref => ref.identityKey
            )
        ]) {

            if (key && !identityKeys.has(key)) {
                throw new Error(
                    'Missing identity: ' + key
                );
            }
        }

        if (
            entry.transition.eligible &&
            entry.transition.reviewReasons.length
        ) {
            throw new Error(
                'Unsafe transition: ' +
                entry.entryId
            );
        }
    }

    const buildId = crypto
        .createHash('sha256')
        .update(JSON.stringify(result))
        .digest('hex');

    const metadata = {
        schemaVersion: result.schemaVersion,
        buildId
    };

    const outputs = {
        'musical-events.json': {
            ...metadata,
            shows: result.shows
        },

        'song-identities.json': {
            ...metadata,
            identities: result.identities
        },

        'review-queue.json': {
            ...metadata,
            ...result.reviewQueue
        }
    };

    const staged = [];

    try {

        for (const [filename, content] of
            Object.entries(outputs)) {

            const destination =
                path.join(databaseDir, filename);

            const temporary =
                destination + '.tmp-' + process.pid;

            fs.writeFileSync(
                temporary,
                JSON.stringify(content, null, 2) + '\n',
                { flag: 'wx' }
            );

            staged.push({
                filename,
                destination,
                temporary
            });

            JSON.parse(
                fs.readFileSync(temporary, 'utf8')
            );
        }

        for (const file of staged) {

            fs.renameSync(
                file.temporary,
                file.destination
            );

            console.log(
                'Generated:',
                file.filename,
                '(' +
                Math.round(
                    fs.statSync(file.destination).size /
                    1024
                ) +
                ' KB)'
            );
        }

    } finally {

        for (const file of staged) {

            if (fs.existsSync(file.temporary)) {
                fs.unlinkSync(file.temporary);
            }
        }
    }

    console.log('\nBuild ID:', buildId);

    console.log({
        shows: result.shows.length,
        entries: entries.length,
        identities: result.identities.length,
        reviews: result.reviewQueue.reviews.length
    });

    console.log(
        '\nMusical database generation complete.'
    );
}

if (require.main === module) {
    generateMusicalDatabase();
}

module.exports = {
    generateMusicalDatabase
};
