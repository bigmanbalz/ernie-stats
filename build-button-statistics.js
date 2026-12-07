const { validateSongBankSettings } =
    require('./validate-song-bank-settings');

function buildButtonStatistics(
    shows,
    entryInventory,
    settings
) {
    validateSongBankSettings(settings);

    const config = settings.button;

    if (!Array.isArray(entryInventory)) {
        throw new Error(
            'Button requires the shared entry inventory.'
        );
    }

    const excludedShows = shows.slice(
        -config.recentExclusion
    );

    const excludedIds = new Set(
        excludedShows.map(s => s.showId)
    );

    const recentIdentityKeys = new Set();

    for (const item of entryInventory) {
        if (
            item.showIds.some(id =>
                excludedIds.has(id)
            )
        ) {
            recentIdentityKeys.add(
                item.identityKey
            );
        }
    }

    function allowedType(item) {
        return (
            item.category === 'original' ||
            item.category === 'cover' ||
            (
                item.category === 'jam' &&
                item.genericJam === true
            )
        );
    }

    function eligible(item) {
        return (
            allowedType(item) &&
            item.occurrenceCount >=
                config.minimumPlays &&
            !recentIdentityKeys.has(
                item.identityKey
            )
        );
    }

    const available =
        entryInventory.filter(eligible);

    function makePool(items, position = null) {
        const unique = new Map();

        for (const item of items) {
            const positionCount =
                position === 'setOpener'
                    ? item.setOpenerCount
                    : position === 'showCloser'
                        ? item.showCloserCount
                        : null;

            if (
                position !== null &&
                positionCount <
                    config.minimumPositionAppearances
            ) {
                continue;
            }

            const candidate = {
                identityKey: item.identityKey,
                title: item.title,
                category: item.category,
                genericJam: item.genericJam,

                occurrenceCount:
                    item.occurrenceCount,

                currentGap: item.currentGap,

                allTimeSongPlays:
                    item.allTimeSongPlays,

                overallOverdueFactor:
                    item.overallOverdueFactor,

                setOpenerCount:
                    item.setOpenerCount,

                showCloserCount:
                    item.showCloserCount,

                positionCount,

                lastPlayed: item.lastPlayed
            };

            const existing = unique.get(
                item.identityKey
            );

            if (
                !existing ||
                (
                    position !== null &&
                    candidate.positionCount >
                        existing.positionCount
                ) ||
                (
                    candidate.positionCount ===
                        existing.positionCount &&
                    candidate.occurrenceCount >
                        existing.occurrenceCount
                )
            ) {
                unique.set(
                    item.identityKey,
                    candidate
                );
            }
        }

        return [...unique.values()].sort(
            (a, b) =>
                a.title.localeCompare(b.title) ||
                a.identityKey.localeCompare(
                    b.identityKey
                )
        );
    }

    const pools = {
        originals: makePool(
            available.filter(item =>
                item.category === 'original' ||
                item.genericJam
            )
        ),

        covers: makePool(
            available.filter(item =>
                item.category === 'cover'
            )
        ),

        setOpeners: makePool(
            available,
            'setOpener'
        ),

        showClosers: makePool(
            available,
            'showCloser'
        )
    };

    return {
        schemaVersion: 1,

        settings: { ...config },

        coverage: {
            totalShows: shows.length,

            excludedShows: excludedIds.size,

            missingSetlistsInExclusion:
                excludedShows.filter(s =>
                    s.completeness.status ===
                        'missing'
                ).length,

            partialSetlistsInExclusion:
                excludedShows.filter(s =>
                    s.completeness.status ===
                        'partial'
                ).length
        },

        excludedShowIds: [...excludedIds],

        counts: Object.fromEntries(
            Object.entries(pools).map(
                ([key, pool]) => [
                    key, pool.length
                ]
            )
        ),

        pools
    };
}

function selectButtonEntry(
    statistics,
    poolName,
    random = Math.random
) {
    if (
        !Object.prototype.hasOwnProperty.call(
            statistics.pools,
            poolName
        )
    ) {
        throw new Error(
            'Unknown Button pool: ' + poolName
        );
    }

    const pool = statistics.pools[poolName];

    if (!pool.length) return null;

    const value = random();

    if (
        !Number.isFinite(value) ||
        value < 0 ||
        value >= 1
    ) {
        throw new Error(
            'Random value must be between 0 and 1.'
        );
    }

    return pool[
        Math.floor(value * pool.length)
    ];
}

module.exports = {
    buildButtonStatistics,
    selectButtonEntry
};
