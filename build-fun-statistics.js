const {
    getLocationKeys
} = require('./build-location-statistics');

function buildFunStatistics(shows, stats, homeMarket) {
    const {
        performances,
        gaps,
        positions,
        pairings,
        sequences,
        records
    } = stats;

    if (
        homeMarket.schemaVersion !== 1 ||
        !Array.isArray(homeMarket.cities)
    ) {
        throw new Error('Invalid home market configuration.');
    }

    const homeCities = new Set();

    for (const city of homeMarket.cities) {
        if (
            !Array.isArray(city) ||
            city.length !== 2 ||
            city.some(v =>
                typeof v !== 'string' || !v.trim()
            )
        ) {
            throw new Error('Invalid home market city.');
        }

        const key = JSON.stringify(city);

        if (homeCities.has(key)) {
            throw new Error('Duplicate home market city.');
        }

        homeCities.add(key);
    }

    const weekdays = [
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday'
    ];

    function ratio(numerator, denominator, scale = 100) {
        return {
            numerator,
            denominator,
            value: denominator
                ? Math.round(
                    numerator / denominator * scale * 10
                ) / 10
                : null
        };
    }

    function calculate(year) {
        const selected = year
            ? shows.filter(s =>
                s.chronologicalDate.startsWith(year + '-')
            )
            : shows;

        const ids = new Set(
            selected.map(s => s.showId)
        );

        const inScope = items =>
            items.filter(r => ids.has(r.showId));

        const complete = selected.filter(
            s => s.completeness.status === 'complete'
        );

        const completeIds = new Set(
            complete.map(s => s.showId)
        );

        const scopedPairs = inScope(pairings.occurrences);

        const segues = scopedPairs.filter(
            p => p.connected
        );

        const jammed = segues.filter(
            p => p.type === 'jammed-through'
        );

        const unresolved = scopedPairs.filter(
            p => p.type === 'unresolved'
        );

        const sandwichCounts = sequences.sandwiches
            .map(s => ({
                sequenceId: s.sequenceId,
                titles: s.titles,
                count: inScope(s.history).length
            }))
            .filter(s => s.count > 0);

        const uniqueSandwiches = sandwichCounts.filter(
            s => s.count === 1
        );

        const scopedStreaks = records.streaks
            .map(s => {
                const showIds = s.showIds.filter(
                    id => ids.has(id)
                );

                return {
                    identityKey: s.identityKey,
                    title: s.title,
                    count: showIds.length,
                    showIds
                };
            })
            .filter(s => s.count >= 2)
            .sort((a, b) =>
                b.count - a.count ||
                a.title.localeCompare(b.title)
            );

        const playCounts = new Map();

        for (const p of inScope(
            performances.performances
        )) {
            if (!playCounts.has(p.identityKey)) {
                playCounts.set(p.identityKey, {
                    identityKey: p.identityKey,
                    title: p.title,
                    count: 0,
                    showIds: []
                });
            }

            const song = playCounts.get(p.identityKey);

            song.count += p.playCount;
            song.showIds.push(p.showId);
        }

        const songs = [...playCounts.values()];

        const oneTimers = songs.filter(
            s => s.count === 1
        ).sort((a, b) =>
            a.title.localeCompare(b.title)
        );

        const homeShows = selected.filter(s =>
            homeCities.has(
                getLocationKeys(s.venue).city
            )
        );

        const dayCounts = weekdays.map(day => ({
            day,
            count: 0,
            showIds: []
        }));

        for (const show of selected) {
            const day = new Date(
                show.chronologicalDate + 'T12:00:00Z'
            ).getUTCDay();

            dayCounts[day].count++;
            dayCounts[day].showIds.push(show.showId);
        }

        const debutRecords = gaps.performanceGaps.filter(
            g => g.debut && completeIds.has(g.showId)
        );

        const scopedPositions = inScope(
            positions.occurrences
        );

        const openers = new Map(
            scopedPositions.filter(
                p => p.type === 'showOpener'
            ).map(p => [p.showId, p])
        );

        const closers = new Map(
            scopedPositions.filter(
                p => p.type === 'showCloser'
            ).map(p => [p.showId, p])
        );

        const fullCircle = [];
        let eligibleShows = 0;

        for (const show of complete) {
            const opener = openers.get(show.showId);
            const closer = closers.get(show.showId);

            if (!opener || !closer) continue;

            // A one-entry show is not a return
            // to its opening song.
            if (opener.entryId === closer.entryId) {
                continue;
            }

            eligibleShows++;

            if (
                opener.identityKey === closer.identityKey
            ) {
                fullCircle.push({
                    showId: show.showId,
                    eventDate: show.eventDate,
                    venue: show.venue,
                    identityKey: opener.identityKey,
                    title: opener.title,
                    openerEntryId: opener.entryId,
                    closerEntryId: closer.entryId
                });
            }
        }

        return {
            year: year || null,

            coverage: {
                shows: selected.length,
                completeShows: complete.length,
                partialShows: selected.filter(
                    s => s.completeness.status === 'partial'
                ).length,
                missingShows: selected.filter(
                    s => s.completeness.status === 'missing'
                ).length
            },

            keepItGoing: {
                ...ratio(segues.length, scopedPairs.length),
                unresolvedTransitions: unresolved.length
            },

            dontStopNow: ratio(
                jammed.length, segues.length
            ),

            oneOfAKind: {
                ...ratio(
                    uniqueSandwiches.length,
                    sandwichCounts.length
                ),
                sandwiches: uniqueSandwiches
            },

            creatureOfHabit: {
                value: scopedStreaks[0]?.count ||
                    (songs.length ? 1 : null),
                leaders: scopedStreaks.length
                    ? scopedStreaks.filter(
                        s => s.count === scopedStreaks[0].count
                    )
                    : songs.flatMap(s =>
                        s.showIds.map(showId => ({
                            identityKey: s.identityKey,
                            title: s.title,
                            count: 1,
                            showIds: [showId]
                        }))
                    ),
                streaks: scopedStreaks
            },

            homeSweetHome: {
                ...ratio(homeShows.length, selected.length),
                marketName: homeMarket.name,
                showIds: homeShows.map(s => s.showId)
            },

            theDayJob: dayCounts.map(d => ({
                ...d,
                percentage: ratio(
                    d.count, selected.length
                ).value
            })),

            freshMaterial: {
                ...ratio(
                    debutRecords.length,
                    complete.length,
                    1
                ),
                debuts: debutRecords
            },

            deepCuts: {
                ...ratio(oneTimers.length, songs.length),
                songs: oneTimers
            },

            fullCircle: {
                value: eligibleShows ? fullCircle.length : null,
                eligibleShows,
                shows: fullCircle
            }
        };
    }

    const years = [...new Set(
        shows.map(s =>
            s.chronologicalDate.slice(0, 4)
        )
    )].sort();

    return {
        schemaVersion: 1,
        allTime: calculate(null),
        years: years.map(calculate)
    };
}

module.exports = { buildFunStatistics };
