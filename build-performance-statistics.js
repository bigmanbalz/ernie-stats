function inspectConnection(start, end, entryIndex) {
    if (start.setIndex !== end.setIndex) {
        return { confirmed: false, reason: 'cross-set-return' };
    }

    let current = start;
    const visited = new Set();
    const interveningEntryIds = [];

    while (current && !visited.has(current.entryId)) {
        visited.add(current.entryId);

        if (!current.transition.eligible) {
            return {
                confirmed: false,
                reason: 'unconfirmed-transition-chain'
            };
        }

        const next = entryIndex.get(
            current.transition.targetEntryId
        );

        if (!next ||
            next.setIndex !== start.setIndex ||
            next.entryIndex <= current.entryIndex ||
            next.entryIndex > end.entryIndex) {
            return {
                confirmed: false,
                reason: 'invalid-transition-chain'
            };
        }

        if (next.entryId === end.entryId) {
            return interveningEntryIds.length
                ? { confirmed: true, interveningEntryIds }
                : {
                    confirmed: false,
                    reason: 'consecutive-song-entries'
                };
        }

        interveningEntryIds.push(next.entryId);
        current = next;
    }

    return {
        confirmed: false,
        reason: 'unconfirmed-transition-chain'
    };
}

function buildPerformanceStatistics(shows) {
    const performances = [];
    const reviews = [];
    const songMap = new Map();

    for (const show of shows) {
        const entries = show.sets.flatMap(s => s.entries);
        const entryIndex = new Map(
            entries.map(e => [e.entryId, e])
        );
        const groups = new Map();

        for (const entry of entries) {
            if (!entry.eligibility.fullPerformance) continue;

            if (!groups.has(entry.identityKey)) {
                groups.set(entry.identityKey, []);
            }

            groups.get(entry.identityKey).push(entry);
        }

        for (const [identityKey, group] of groups) {
            const splits = [];
            const unconfirmedReturns = [];

            for (let i = 1; i < group.length; i++) {
                const start = group[i - 1];
                const end = group[i];

                const connection = inspectConnection(
                    start, end, entryIndex
                );

                const record = {
                    fromEntryId: start.entryId,
                    toEntryId: end.entryId,
                    ...connection
                };

                if (connection.confirmed) {
                    splits.push(record);
                } else {
                    unconfirmedReturns.push(record);
                }
            }

            const performance = {
                performanceId: JSON.stringify([
                    show.showId, identityKey
                ]),
                identityKey,
                title: group[0].title,
                showId: show.showId,
                showIndex: show.showIndex,
                eventDate: show.eventDate,
                chronologicalDate: show.chronologicalDate,
                venue: show.venue,
                sourceUrl: show.sourceUrl,
                playCount: 1,
                segmentCount: group.length,
                segmentEntryIds: group.map(e => e.entryId),
                splitPerformance: splits.length > 0,
                totalSplits: splits.length,
                splits,
                unconfirmedReturns,
                needsReview: unconfirmedReturns.length > 0,
                unfinished: group.some(e => e.unfinished),
                incomplete: group.some(e => e.incomplete)
            };

            performances.push(performance);

            if (performance.needsReview) {
                reviews.push({
                    category: 'performance-count',
                    reason: 'possible-double-play',
                    showId: show.showId,
                    identityKey,
                    sourceTitle: group[0].title,
                    date: show.eventDate,
                    venue: show.venue.name,
                    city: show.venue.city.name,
                    sourceUrl: show.sourceUrl,
                    proposedInterpretation: {
                        playCount: 1,
                        totalSplits: splits.length,
                        segments: group.map(e => ({
                            entryId: e.entryId,
                            setIndex: e.setIndex,
                            entryIndex: e.entryIndex,
                            sourceTitle: e.sourceTitle,
                            sourceInfo: e.sourceInfo
                        })),
                        unconfirmedReturns
                    },
                    resolutionOptions: [
                        'confirm-split',
                        'confirm-double-play',
                        'correct-source',
                        'accept-as-written',
                        'defer'
                    ]
                });
            }

            if (!songMap.has(identityKey)) {
                songMap.set(identityKey, {
                    identityKey,
                    title: group[0].title,
                    playCount: 0,
                    segmentCount: 0,
                    splitPerformances: 0,
                    totalSplits: 0,
                    reviewCount: 0,
                    performanceIds: []
                });
            }

            const song = songMap.get(identityKey);

            song.playCount += performance.playCount;
            song.segmentCount += performance.segmentCount;
            song.splitPerformances += Number(
                performance.splitPerformance
            );
            song.totalSplits += performance.totalSplits;
            song.reviewCount += Number(performance.needsReview);
            song.performanceIds.push(performance.performanceId);
        }
    }

    const songs = [...songMap.values()].sort(
        (a, b) => a.identityKey.localeCompare(b.identityKey)
    );

    return {
        schemaVersion: 1,
        performances,
        songs,
        reviews,
        summary: {
            playCount: performances.reduce(
                (n, p) => n + p.playCount, 0
            ),
            segmentCount: performances.reduce(
                (n, p) => n + p.segmentCount, 0
            ),
            uniqueSongs: songs.length,
            splitPerformances: performances.filter(
                p => p.splitPerformance
            ).length,
            totalSplits: performances.reduce(
                (n, p) => n + p.totalSplits, 0
            ),
            possibleDoublePlays: reviews.length
        }
    };
}

module.exports = {
    inspectConnection,
    buildPerformanceStatistics
};
