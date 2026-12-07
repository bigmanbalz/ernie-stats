/**
 * Publication safeguards for the versioned archive.
 *
 * Responsibilities:
 * - Prevent unexpected source data loss.
 * - Prevent simultaneous database publications.
 *
 * Statistical calculations belong in the
 * statistical engines, not this module.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

/**
 * Compare incoming source data against the
 * currently activated archive.
 *
 * Corrections are permitted, but unexpected
 * removal of shows or entire documented
 * setlists requires explicit intervention.
 */

function validateSourcePreservation(
    root,
    sourceShows
) {
    const pointerFile = path.join(
        root, 'current.json'
    );

    if (!fs.existsSync(pointerFile)) {
        return {
            previousShows: 0,
            incomingShows: sourceShows.length
        };
    }

    const pointer = JSON.parse(
        fs.readFileSync(pointerFile, 'utf8')
    );

    assert(
        /^[a-f0-9]{64}$/.test(pointer.buildId),
        'Invalid active build identifier'
    );

    const previous = JSON.parse(
        fs.readFileSync(
            path.join(
                root,
                'builds',
                pointer.buildId,
                'public',
                'shows.json'
            ),
            'utf8'
        )
    );

    assert.strictEqual(
        previous.archiveBuildId,
        pointer.archiveBuildId,
        'Previous archive identity mismatch'
    );

    assert(Array.isArray(previous.data));

    const incoming = new Map(
        sourceShows.map(show => [
            show.id, show
        ])
    );

    const missingShows = [];
    const erasedSetlists = [];

    for (const show of previous.data) {

        const replacement =
            incoming.get(show.showId);

        if (!replacement) {
            missingShows.push(show.showId);
            continue;
        }

        const previousEntries =
            show.sets.reduce(
                (n, set) =>
                    n + set.entries.length,
                0
            );

        const incomingEntries =
            (replacement.sets?.set || [])
                .reduce(
                    (n, set) =>
                        n + (set.song || []).length,
                    0
                );

        if (
            previousEntries > 0 &&
            incomingEntries === 0
        ) {
            erasedSetlists.push(show.showId);
        }
    }

    if (missingShows.length) {
        throw new Error(
            'Source preservation blocked: ' +
            'missing previously documented shows: ' +
            missingShows.join(', ')
        );
    }

    if (erasedSetlists.length) {
        throw new Error(
            'Source preservation blocked: ' +
            'previously populated setlists erased: ' +
            erasedSetlists.join(', ')
        );
    }

    return {
        previousShows: previous.data.length,
        incomingShows: sourceShows.length
    };
}

/**
 * Acquire an exclusive publication lock.
 *
 * The lock is released after normal completion
 * or a handled failure. A terminated process
 * may leave a lock requiring manual inspection.
 */

function acquirePublicationLock(root) {

    fs.mkdirSync(root, {
        recursive: true,
        mode: 0o700
    });

    const lockFile = path.join(
        root, '.publication.lock'
    );

    let descriptor;

    try {
        descriptor = fs.openSync(
            lockFile, 'wx', 0o600
        );
    } catch (error) {
        if (error.code === 'EEXIST') {
            throw new Error(
                'Publication locked: ' +
                'another update is running or ' +
                'a previous update was interrupted'
            );
        }

        throw error;
    }

    try {
        fs.writeFileSync(
            descriptor,
            JSON.stringify({
                pid: process.pid,
                startedAt:
                    new Date().toISOString()
            }, null, 2) + '\n'
        );
    } catch (error) {
        fs.closeSync(descriptor);
        fs.unlinkSync(lockFile);
        throw error;
    }

    fs.closeSync(descriptor);

    let released = false;

    return function release() {
        if (released) return;

        fs.unlinkSync(lockFile);
        released = true;
    };
}

module.exports = {
    validateSourcePreservation,
    acquirePublicationLock
};
