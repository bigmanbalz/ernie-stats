function buildRecordStatistics(shows, stats) {
    const {
        performances,
        gaps,
        references,
        pairings
    } = stats;

    const byShow = new Map();

    for (const show of shows) {
        byShow.set(show.showId, {
            showId: show.showId,
            eventDate: show.eventDate,
            chronologicalDate: show.chronologicalDate,
            venue: show.venue,
            completeness: show.completeness.status,
            songPlays: 0,
            musicalEntries: 0,
            jams: 0,
            teases: 0,
            splits: 0,
            debuts: 0,
            bustouts: 0,
            monsterGaps: 0,
            segues: 0
        });
    }

    for (const p of performances.performances) {
        const record = byShow.get(p.showId);

        record.songPlays += p.playCount;
        record.splits += p.totalSplits;
    }

    for (const g of gaps.performanceGaps) {
        if (g.debut) {
            byShow.get(g.showId).debuts++;
        }
    }

    for (const g of gaps.bustouts) {
        const record = byShow.get(g.showId);

        record.bustouts++;

        if (g.status === 'monster') {
            record.monsterGaps++;
        }
    }

    for (const r of references.occurrences) {
        const record = byShow.get(r.showId);

        if (r.group === 'jam') {
            record.jams++;
        } else {
            record.teases++;
        }
    }

    const connectedPairs = new Map();

    for (const p of pairings.occurrences) {
        if (!p.connected) continue;

        byShow.get(p.showId).segues++;

        connectedPairs.set(
            JSON.stringify([
                p.fromEntryId,
                p.toEntryId
            ]),
            p
        );
    }

    const sets = [];
    const connectedRuns = [];

    for (const show of shows) {
        for (const set of show.sets) {
            const entries = set.entries.filter(
                e => e.eligibility.musicalEntry
            );

            byShow.get(show.showId)
                .musicalEntries += entries.length;

            if (
                show.completeness.status !== 'complete'
            ) continue;

            const base = {
                showId: show.showId,
                eventDate: show.eventDate,
                chronologicalDate: show.chronologicalDate,
                venue: show.venue,
                setIndex: set.setIndex,
                encore: set.encore
            };

            const fullSongs = new Set(
                entries.filter(
                    e => e.eligibility.fullPerformance
                ).map(e => e.identityKey)
            );

            sets.push({
                ...base,
                songCount: fullSongs.size,
                musicalEntries: entries.length
            });

            let run = [];

            function finishRun() {
                if (run.length >= 2) {
                    connectedRuns.push({
                        ...base,
                        length: run.length,
                        transitionTypes: run.slice(1).map(
                            (entry, i) => connectedPairs.get(
                                JSON.stringify([
                                    run[i].entryId,
                                    entry.entryId
                                ])
                            ).type
                        ),
                        display: run.map((entry, i) => {
                            if (!i) return entry.title;

                            const pair = connectedPairs.get(
                                JSON.stringify([
                                    run[i - 1].entryId,
                                    entry.entryId
                                ])
                            );

                            return (
                                pair.type === 'jammed-through'
                                    ? ' -> '
                                    : ' > '
                            ) + entry.title;
                        }).join(''),
                        titles: run.map(e => e.title),
                        entryIds: run.map(e => e.entryId),
                        identityKeys: run.map(
                            e => e.identityKey
                        )
                    });
                }

                run = [];
            }

            for (const entry of entries) {
                if (!run.length) {
                    run.push(entry);
                    continue;
                }

                const previous = run[run.length - 1];

                const key = JSON.stringify([
                    previous.entryId,
                    entry.entryId
                ]);

                if (connectedPairs.has(key)) {
                    run.push(entry);
                } else {
                    finishRun();
                    run.push(entry);
                }
            }

            finishRun();
        }
    }

    const showRecords = [...byShow.values()];

    const completeShows = showRecords.filter(
        s => s.completeness === 'complete'
    );

    function leaders(items, field, ascending = false) {
        return [...items].sort((a, b) =>
            (ascending
                ? a[field] - b[field]
                : b[field] - a[field]) ||
            a.chronologicalDate.localeCompare(
                b.chronologicalDate
            ) ||
            a.showId.localeCompare(b.showId)
        );
    }

    const streaks = [];
    const songHistories = new Map();

    const showPositions = new Map(
        shows.map((s, i) => [s.showId, i])
    );

    for (const p of performances.performances) {
        if (!songHistories.has(p.identityKey)) {
            songHistories.set(p.identityKey, []);
        }

        songHistories.get(p.identityKey).push(p);
    }

    for (const history of songHistories.values()) {
        history.sort((a, b) =>
            showPositions.get(a.showId) -
            showPositions.get(b.showId)
        );

        let run = [];

        function finishStreak() {
            if (run.length >= 2) {
                streaks.push({
                    identityKey: run[0].identityKey,
                    title: run[0].title,
                    count: run.length,
                    firstShowId: run[0].showId,
                    firstDate: run[0].eventDate,
                    lastShowId:
                        run[run.length - 1].showId,
                    lastDate:
                        run[run.length - 1].eventDate,
                    showIds: run.map(p => p.showId)
                });
            }

            run = [];
        }

        for (const p of history) {
            const previous = run[run.length - 1];

            if (
                previous &&
                showPositions.get(p.showId) !==
                showPositions.get(previous.showId) + 1
            ) {
                finishStreak();
            }

            run.push(p);
        }

        finishStreak();
    }

    streaks.sort((a, b) =>
        b.count - a.count ||
        a.title.localeCompare(b.title) ||
        showPositions.get(a.firstShowId) -
        showPositions.get(b.firstShowId)
    );

    const milestones = [];

    function addMilestone(type, count, record, details) {
        milestones.push({
            type,
            count,
            showId: record.showId,
            eventDate: record.eventDate,
            chronologicalDate: record.chronologicalDate,
            venue: record.venue,
            major: count % 100 === 0,
            ...details
        });
    }

    const venueVisits = new Map();

    const {
        getLocationKeys
    } = require('./build-location-statistics');

    for (let i = 0; i < shows.length; i++) {
        const show = shows[i];
        const count = i + 1;

        if (count % 25 === 0) {
            addMilestone('band-shows', count, show);
        }

        const key = getLocationKeys(show.venue).venue;

        const visits = (venueVisits.get(key) || 0) + 1;

        venueVisits.set(key, visits);

        if (visits % 25 === 0) {
            addMilestone(
                'venue-visits',
                visits,
                show,
                { locationKey: key }
            );
        }
    }

    const firstEntryOrder = new Map();

    for (const show of shows) {
        let order = 0;

        for (const set of show.sets) {
            for (const entry of set.entries) {
                if (!entry.eligibility.fullPerformance) {
                    continue;
                }

                const key = JSON.stringify([
                    show.showId,
                    entry.identityKey
                ]);

                if (!firstEntryOrder.has(key)) {
                    firstEntryOrder.set(key, order);
                }

                order++;
            }
        }
    }

    const debuts = gaps.performanceGaps
        .filter(g => g.debut)
        .sort((a, b) =>
            showPositions.get(a.showId) -
            showPositions.get(b.showId) ||
            firstEntryOrder.get(JSON.stringify([
                a.showId, a.identityKey
            ])) -
            firstEntryOrder.get(JSON.stringify([
                b.showId, b.identityKey
            ]))
        );

    for (let i = 0; i < debuts.length; i++) {
        const count = i + 1;

        if (count % 25 === 0) {
            const d = debuts[i];

            addMilestone(
                'repertoire',
                count,
                d,
                {
                    identityKey: d.identityKey,
                    title: d.title
                }
            );
        }
    }

    for (const g of gaps.performanceGaps) {
        if (g.playNumber % 25 === 0) {
            addMilestone(
                'song-plays',
                g.playNumber,
                g,
                {
                    identityKey: g.identityKey,
                    title: g.title
                }
            );
        }
    }

    milestones.sort((a, b) =>
        showPositions.get(a.showId) -
        showPositions.get(b.showId) ||
        a.type.localeCompare(b.type) ||
        (a.title || '').localeCompare(b.title || '')
    );

    return {
        schemaVersion: 1,
        showRecords,
        sets,
        streaks,
        connectedRuns: leaders(
            connectedRuns, 'length'
        ),
        milestones,
        records: {
            mostSongsInShow: leaders(
                completeShows, 'songPlays'
            ),
            fewestSongsInShow: leaders(
                completeShows.filter(
                    s => s.songPlays > 0
                ),
                'songPlays',
                true
            ),
            mostSongsInSet: leaders(
                sets.filter(s => !s.encore),
                'songCount'
            ),
            mostJamsInShow: leaders(
                completeShows.filter(s => s.jams > 0),
                'jams'
            ),
            mostTeasesInShow: leaders(
                completeShows.filter(s => s.teases > 0),
                'teases'
            ),
            mostSplitsInShow: leaders(
                completeShows.filter(s => s.splits > 0),
                'splits'
            ),
            mostDebutsInShow: leaders(
                completeShows.filter(s => s.debuts > 0),
                'debuts'
            ),
            mostBustoutsInShow: leaders(
                completeShows.filter(s => s.bustouts > 0),
                'bustouts'
            )
        }
    };
}

module.exports = { buildRecordStatistics };
