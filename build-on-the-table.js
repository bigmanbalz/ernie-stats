const { validateSongBankSettings } =
    require('./validate-song-bank-settings');

function buildOnTheTable(
    shows,
    performanceStatistics,
    positionStatistics,
    overallSongs,
    settings
) {
    validateSongBankSettings(settings);

    const config = settings.onTheTable;

    const excludedIds = new Set(
        shows.slice(
            -config.recentExclusion
        ).map(s => s.showId)
    );

    const inventory = new Map();

    const overallMap = new Map(
        overallSongs.map(s => [
            s.identityKey, s
        ])
    );

    const categoryNames = {
        original: 'originals',
        cover: 'covers',
        jam: 'jams',
        tease: 'teases',
        other: 'otherEntries'
    };

    function inventoryKey(identityKey, category) {
        return JSON.stringify([
            identityKey, category
        ]);
    }

    function getItem(identityKey, title, category) {
        const key = inventoryKey(
            identityKey, category
        );

        if (!inventory.has(key)) {
            inventory.set(key, {
                inventoryKey: key,
                identityKey,
                title,
                category,
                group: categoryNames[category],
                occurrenceCount: 0,
                showIds: new Set(),
                history: [],
                setOpenerHistory: [],
                showCloserHistory: [],
                genericJam: false
            });
        }

        return inventory.get(key);
    }

    const entryMap = new Map();

    for (const show of shows) {
        for (const set of show.sets) {
            for (const entry of set.entries) {
                entryMap.set(
                    entry.entryId, entry
                );
            }
        }
    }

    // Full songs use validated performance counts.

    for (const p of
        performanceStatistics.performances
    ) {
        const categories = new Set();

        for (const id of p.segmentEntryIds) {
            const entry = entryMap.get(id);

            if (
                entry &&
                ['original', 'cover'].includes(
                    entry.category
                )
            ) {
                categories.add(entry.category);
            }
        }

        for (const category of categories) {
            const item = getItem(
                p.identityKey,
                p.title,
                category
            );

            item.occurrenceCount += p.playCount;
            item.showIds.add(p.showId);

            item.history.push({
                showId: p.showId,
                showIndex: p.showIndex,
                eventDate: p.eventDate,
                chronologicalDate:
                    p.chronologicalDate,
                venue: p.venue,
                performanceId: p.performanceId,
                occurrenceCount: p.playCount
            });
        }
    }

    // Standalone entries remain distinct from
    // embedded references and full performances.

    for (let i = 0; i < shows.length; i++) {
        const show = shows[i];

        for (const set of show.sets) {
            for (const entry of set.entries) {
                if (!entry.identityKey) continue;

                if (
                    entry.eligibility.fullPerformance
                ) {
                    continue;
                }

                if (
                    !['jam', 'tease', 'other']
                        .includes(entry.category)
                ) {
                    continue;
                }

                if (
                    entry.category !== 'other' &&
                    !entry.eligibility
                        .standaloneMusicalEntry
                ) {
                    continue;
                }

                const item = getItem(
                    entry.identityKey,
                    entry.title,
                    entry.category
                );

                item.occurrenceCount++;
                item.showIds.add(show.showId);

                if (
                    entry.category === 'jam' &&
                    entry.subtype === 'generic'
                ) {
                    item.genericJam = true;
                }

                item.history.push({
                    showId: show.showId,
                    showIndex: i,
                    eventDate: show.eventDate,
                    chronologicalDate:
                        show.chronologicalDate,
                    venue: show.venue,
                    entryId: entry.entryId,
                    setIndex: entry.setIndex,
                    entryIndex: entry.entryIndex,
                    occurrenceCount: 1
                });
            }
        }
    }

    // Reuse validated positional histories.

    for (const position of
        positionStatistics.occurrences
    ) {
        if (
            !['setOpener', 'showCloser']
                .includes(position.type)
        ) {
            continue;
        }

        const entry = entryMap.get(
            position.entryId
        );

        if (!entry) continue;

        const item = inventory.get(
            inventoryKey(
                entry.identityKey,
                entry.category
            )
        );

        if (!item) continue;

        if (position.type === 'setOpener') {
            item.setOpenerHistory.push(position);
        }

        if (position.type === 'showCloser') {
            item.showCloserHistory.push(position);
        }
    }

    // Exclude recent appearances regardless of
    // position or original/cover classification.

    const recentIdentityKeys = new Set();

    for (const item of inventory.values()) {
        if (
            [...item.showIds].some(id =>
                excludedIds.has(id)
            )
        ) {
            recentIdentityKeys.add(
                item.identityKey
            );
        }
    }

    const entries = [...inventory.values()]
        .map(item => {
            const history = item.history.sort(
                (a, b) =>
                    a.showIndex - b.showIndex
            );

            const last =
                history[history.length - 1];

            const global = overallMap.get(
                item.identityKey
            );

            const recentlyPlayed =
                recentIdentityKeys.has(
                    item.identityKey
                );

            return {
                ...item,
                showIds: [...item.showIds],
                showCount: item.showIds.size,
                history,

                recentlyPlayed,

                currentGap:
                    shows.length - 1 -
                    last.showIndex,

                lastPlayed: last,

                allTimeSongPlays:
                    global?.allTimePlays ?? null,

                overallOverdueFactor:
                    global?.overdueFactor ?? null,

                setOpenerCount:
                    item.setOpenerHistory.length,

                showCloserCount:
                    item.showCloserHistory.length
            };
        });

    function eligible(item) {
        return (
            !item.recentlyPlayed &&
            item.occurrenceCount >=
                config.minimumOccurrences
        );
    }

    function grouped(items, sortField) {
        const groups = {
            originals: [],
            covers: [],
            jams: [],
            teases: [],
            otherEntries: []
        };

        const sorted = [...items].sort(
            (a, b) =>
                b[sortField] - a[sortField] ||
                b.occurrenceCount -
                    a.occurrenceCount ||
                a.title.localeCompare(b.title) ||
                a.inventoryKey.localeCompare(
                    b.inventoryKey
                )
        );

        for (const item of sorted) {
            groups[item.group].push(item);
        }

        return groups;
    }

    const available = entries.filter(eligible);

    const lists = {
        allAvailableEntries: grouped(
            available,
            'occurrenceCount'
        ),

        availableSetOpeners: grouped(
            available.filter(item =>
                item.category !== 'other' &&
                item.setOpenerCount >=
                    config.minimumPositionAppearances
            ),
            'setOpenerCount'
        ),

        availableShowClosers: grouped(
            available.filter(item =>
                item.category !== 'other' &&
                item.showCloserCount >=
                    config.minimumPositionAppearances
            ),
            'showCloserCount'
        )
    };

    return {
        schemaVersion: 1,
        settings: { ...config },

        coverage: {
            totalShows: shows.length,
            excludedShows: excludedIds.size,

            missingSetlistsInExclusion:
                shows.filter(s =>
                    excludedIds.has(s.showId) &&
                    s.completeness.status ===
                        'missing'
                ).length,

            partialSetlistsInExclusion:
                shows.filter(s =>
                    excludedIds.has(s.showId) &&
                    s.completeness.status ===
                        'partial'
                ).length
        },

        excludedShowIds: [...excludedIds],

        entryInventory: entries,

        lists
    };
}

module.exports = { buildOnTheTable };
