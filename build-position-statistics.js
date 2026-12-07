function buildPositionStatistics(shows, gapStatistics) {
    const occurrences = [];
    const songMap = new Map();
    const showMap = new Map();

    const positionTypes = [
        'showOpener',
        'showCloser',
        'setOpener',
        'setCloser',
        'encore'
    ];

    function addPosition(show, entry, type) {
        const record = {
            identityKey: entry.identityKey,
            title: entry.title,
            category: entry.category,
            type,
            showId: show.showId,
            showIndex: show.showIndex,
            eventDate: show.eventDate,
            chronologicalDate: show.chronologicalDate,
            venue: show.venue,
            setIndex: entry.setIndex,
            entryIndex: entry.entryIndex,
            entryId: entry.entryId
        };

        occurrences.push(record);

        if (!songMap.has(entry.identityKey)) {
            songMap.set(entry.identityKey, {
                identityKey: entry.identityKey,
                title: entry.title,
                counts: Object.fromEntries(
                    positionTypes.map(type => [type, 0])
                ),
                histories: Object.fromEntries(
                    positionTypes.map(type => [type, []])
                )
            });
        }

        const song = songMap.get(entry.identityKey);

        song.counts[type]++;
        song.histories[type].push(record);
        showMap.get(show.showId).positions.push(record);
    }

    for (const show of shows) {
        const completeness = show.completeness;

        const complete =
            completeness.status === 'complete';

        const openerConfirmed =
            completeness.eligibility.openerStatistics;

        const closerConfirmed =
            completeness.eligibility.closerStatistics;

        const musicalSets = show.sets.map(set => ({
            ...set,
            musicalEntries: set.entries.filter(
                e => e.eligibility.musicalEntry
            )
        }));

        const musicalEntries = musicalSets.flatMap(
            set => set.musicalEntries
        );

        const showRecord = {
            showId: show.showId,
            positions: [],
            debuts: []
        };

        showMap.set(show.showId, showRecord);

        if (!musicalEntries.length) continue;

        if (openerConfirmed) {
            addPosition(
                show, musicalEntries[0], 'showOpener'
            );
        }

        if (closerConfirmed) {
            addPosition(
                show,
                musicalEntries[musicalEntries.length - 1],
                'showCloser'
            );
        }

        for (const set of musicalSets) {
            const entries = set.musicalEntries;

            if (!entries.length) continue;

            if (set.encore) {
                const seen = new Set();

                for (const entry of entries) {
                    if (seen.has(entry.identityKey)) continue;
                    seen.add(entry.identityKey);

                    addPosition(show, entry, 'encore');
                }

                continue;
            }

            if (complete) {
                addPosition(show, entries[0], 'setOpener');

                addPosition(
                    show,
                    entries[entries.length - 1],
                    'setCloser'
                );
            }
        }
    }

    const debuts = gapStatistics.performanceGaps
        .filter(record => record.debut)
        .map(record => ({
            identityKey: record.identityKey,
            title: record.title,
            type: 'full-performance',
            showId: record.showId,
            eventDate: record.eventDate,
            chronologicalDate: record.chronologicalDate,
            venue: record.venue,
            performanceId: record.performanceId
        }));

    for (const debut of debuts) {
        showMap.get(debut.showId).debuts.push(debut);
    }

    const songs = [...songMap.values()].sort(
        (a, b) => a.identityKey.localeCompare(b.identityKey)
    );

    const counts = Object.fromEntries(
        positionTypes.map(type => [
            type,
            occurrences.filter(r => r.type === type).length
        ])
    );

    return {
        schemaVersion: 1,
        songs,
        occurrences,
        debuts,
        shows: [...showMap.values()],
        summary: {
            ...counts,
            fullSongDebuts: debuts.length,
            uniquePositionalSongs: songs.length
        }
    };
}

module.exports = { buildPositionStatistics };
