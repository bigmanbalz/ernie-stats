const {
    getLocationKeys
} = require('./build-location-statistics');

function buildAnnualStatistics(shows, stats) {
    const {
        performances,
        gaps,
        positions,
        references,
        pairings,
        sequences
    } = stats;

    const years = [...new Set(
        shows.map(s => s.chronologicalDate.slice(0, 4))
    )].sort();

    const globalSongs = new Map(
        gaps.songs.map(s => [s.identityKey, s])
    );

    const seenLocations = {
        venue: new Set(),
        city: new Set(),
        state: new Set()
    };

    const annual = [];

    function rank(items, field = 'count') {
        return items.sort((a, b) =>
            b[field] - a[field] ||
            a.title.localeCompare(b.title)
        );
    }

    function countBy(items, keyFn, titleFn) {
        const map = new Map();

        for (const item of items) {
            const key = keyFn(item);

            if (!map.has(key)) {
                map.set(key, {
                    identityKey: key,
                    title: titleFn(item),
                    count: 0
                });
            }

            map.get(key).count++;
        }

        return rank([...map.values()]);
    }

    for (const year of years) {
        const yearShows = shows.filter(s =>
            s.chronologicalDate.startsWith(year + '-')
        );

        const ids = new Set(
            yearShows.map(s => s.showId)
        );

        const inYear = records =>
            records.filter(r => ids.has(r.showId));

        const yearPerformances =
            inYear(performances.performances);

        const yearGaps =
            inYear(gaps.performanceGaps);

        const yearBustouts =
            inYear(gaps.bustouts);

        const yearReferences =
            inYear(references.occurrences);

        const yearPositions =
            inYear(positions.occurrences);

        const yearPairings =
            inYear(pairings.occurrences);

        const yearSandwiches =
            inYear(sequences.sandwichOccurrences);

        const fullDebuts =
            yearGaps.filter(g => g.debut);

        const referenceDebuts =
            inYear(references.debuts);

        const songMap = new Map();

        for (const p of yearPerformances) {
            if (!songMap.has(p.identityKey)) {
                const global =
                    globalSongs.get(p.identityKey);

                songMap.set(p.identityKey, {
                    identityKey: p.identityKey,
                    title: p.title,
                    categories: new Set(),
                    playCount: 0,
                    segmentCount: 0,
                    splitPerformances: 0,
                    totalSplits: 0,
                    history: [],
                    allTimePlayCount: global.playCount,
                    allTimeCurrentGap: global.currentGap,
                    debut: false
                });
            }

            const song = songMap.get(p.identityKey);

            song.playCount += p.playCount;
            song.segmentCount += p.segmentCount;
            song.totalSplits += p.totalSplits;

            if (p.splitPerformance) {
                song.splitPerformances++;
            }

            song.history.push(p);
        }

        const locationMaps = {
            venue: new Map(),
            city: new Map(),
            state: new Map()
        };

        for (const show of yearShows) {
            for (const set of show.sets) {
                for (const entry of set.entries) {
                    if (
                        entry.eligibility.fullPerformance &&
                        songMap.has(entry.identityKey)
                    ) {
                        songMap.get(entry.identityKey)
                            .categories.add(entry.category);
                    }
                }
            }

            const keys = getLocationKeys(show.venue);

            const names = {
                venue: show.venue.name,
                city: show.venue.city.name,
                state: show.venue.city.state ||
                    show.venue.city.stateCode
            };

            for (const type of ['venue', 'city', 'state']) {
                const map = locationMaps[type];
                const key = keys[type];

                if (!map.has(key)) {
                    map.set(key, {
                        locationKey: key,
                        title: names[type],
                        stateCode: show.venue.city.stateCode,
                        count: 0,
                        showIds: [],
                        firstVisitedThisYear:
                            !seenLocations[type].has(key)
                    });
                }

                const location = map.get(key);

                location.count++;
                location.showIds.push(show.showId);
                seenLocations[type].add(key);
            }
        }

        for (const debut of fullDebuts) {
            songMap.get(debut.identityKey).debut = true;
        }

        const songs = rank(
            [...songMap.values()].map(s => ({
                ...s,
                categories: [...s.categories],
                firstPlayed: s.history[0],
                lastPlayed:
                    s.history[s.history.length - 1]
            })),
            'playCount'
        );

        const originals = songs.filter(s =>
            s.categories.includes('original')
        );

        const covers = songs.filter(s =>
            s.categories.includes('cover')
        );

        const jams = yearReferences.filter(
            r => r.group === 'jam'
        );

        const teases = yearReferences.filter(
            r => r.group === 'tease'
        );

        const mostJammed = countBy(
            jams.filter(r => !r.generic),
            r => r.identityKey,
            r => r.title
        );

        const mostTeased = countBy(
            teases,
            r => r.identityKey,
            r => r.title
        );

        const hostedJams = countBy(
            jams.filter(r => r.hostIdentityKey),
            r => r.hostIdentityKey,
            r => r.hostTitle
        );

        const hostedTeases = countBy(
            teases.filter(r => r.hostIdentityKey),
            r => r.hostIdentityKey,
            r => r.hostTitle
        );

        const positional = {};

        for (const type of [
            'showOpener',
            'showCloser',
            'setOpener',
            'setCloser',
            'encore'
        ]) {
            positional[type] = countBy(
                yearPositions.filter(r => r.type === type),
                r => r.identityKey,
                r => r.title
            );
        }

        const venues = rank(
            [...locationMaps.venue.values()]
        );

        const cities = rank(
            [...locationMaps.city.values()]
        );

        const states = rank(
            [...locationMaps.state.values()]
        );

        const previousYear = annual.find(
            a => Number(a.year) === Number(year) - 1
        );

        const droppedSongs = previousYear
            ? previousYear.songs.filter(
                s => !songMap.has(s.identityKey)
            ).map(s => ({
                identityKey: s.identityKey,
                title: s.title,
                previousYearPlayCount: s.playCount,
                allTimePlayCount: s.allTimePlayCount,
                allTimeCurrentGap: s.allTimeCurrentGap
            }))
            : [];

        const rankedBustouts = [...yearBustouts]
            .sort((a, b) =>
                b.gap - a.gap ||
                a.chronologicalDate.localeCompare(
                    b.chronologicalDate
                )
            );

        const annualPairings = pairings.pairings
            .map(p => {
                const history = inYear(p.history);

                return {
                    ...p,
                    history,
                    count: history.length,
                    ordinaryCount: history.filter(
                        h => h.type === 'ordinary'
                    ).length,
                    stopStartCount: history.filter(
                        h => h.type === 'stop-start'
                    ).length,
                    jammedThroughCount: history.filter(
                        h => h.type === 'jammed-through'
                    ).length,
                    unresolvedCount: history.filter(
                        h => h.type === 'unresolved'
                    ).length,
                    segueCount: history.filter(
                        h => h.connected
                    ).length,
                    showIds: [...new Set(
                        history.map(h => h.showId)
                    )],
                    showCount: new Set(
                        history.map(h => h.showId)
                    ).size,
                    firstOccurrence: history[0] || null,
                    lastOccurrence:
                        history[history.length - 1] || null
                };
            })
            .filter(p => p.count > 0)
            .sort((a, b) =>
                b.count - a.count ||
                a.pairingId.localeCompare(b.pairingId)
            );

        function filterSequences(groups, minimum) {
            return groups.map(group => {
                const history = inYear(group.history);

                return {
                    ...group,
                    history,
                    count: history.length,
                    connectedCount: history.filter(
                        h => h.connected
                    ).length,
                    fullyJammedThroughCount: history.filter(
                        h => h.fullyJammedThrough
                    ).length,
                    unresolvedCount: history.filter(
                        h => h.needsReview
                    ).length,
                    showIds: [...new Set(
                        history.map(h => h.showId)
                    )],
                    showCount: new Set(
                        history.map(h => h.showId)
                    ).size,
                    firstOccurrence: history[0] || null,
                    lastOccurrence:
                        history[history.length - 1] || null
                };
            }).filter(g => g.count >= minimum)
                .sort((a, b) =>
                    b.count - a.count ||
                    b.length - a.length ||
                    a.sequenceId.localeCompare(b.sequenceId)
                );
        }

        const annualSequences = filterSequences(
            sequences.sequences, 2
        );

        const annualSandwiches = filterSequences(
            sequences.sandwiches, 1
        );

        const sandwichHosts = countBy(
            yearSandwiches,
            s => s.outerIdentityKey,
            s => s.outerTitle
        );

        const summary = {
            shows: yearShows.length,
            completeShows: yearShows.filter(
                s => s.completeness.status === 'complete'
            ).length,
            partialShows: yearShows.filter(
                s => s.completeness.status === 'partial'
            ).length,
            missingShows: yearShows.filter(
                s => s.completeness.status === 'missing'
            ).length,
            uniqueSongs: songs.length,
            uniqueOriginals: originals.length,
            uniqueCovers: covers.length,
            totalPlays: songs.reduce(
                (n, s) => n + s.playCount, 0
            ),
            fullDebuts: fullDebuts.length,
            jamDebuts: referenceDebuts.filter(
                r => r.group === 'jam'
            ).length,
            teaseDebuts: referenceDebuts.filter(
                r => r.group === 'tease'
            ).length,
            bustouts: yearBustouts.length,
            standardBustouts: yearBustouts.filter(
                g => g.status === 'bustout'
            ).length,
            monsterGaps: yearBustouts.filter(
                g => g.status === 'monster'
            ).length,
            jams: jams.length,
            teases: teases.length,
            splitPerformances: yearPerformances.filter(
                p => p.splitPerformance
            ).length,
            totalSplits: yearPerformances.reduce(
                (n, p) => n + p.totalSplits, 0
            ),
            sandwiches: yearSandwiches.length,
            pairings: yearPairings.length,
            segues: yearPairings.filter(
                p => p.connected
            ).length,
            jammedThroughSegues: yearPairings.filter(
                p => p.type === 'jammed-through'
            ).length,
            ordinaryPairings: yearPairings.filter(
                p => p.type === 'ordinary'
            ).length,
            unresolvedTransitions: yearPairings.filter(
                p => p.type === 'unresolved'
            ).length,
            uniqueVenues: venues.length,
            uniqueCities: cities.length,
            uniqueStates: states.length,
            newVenues: venues.filter(
                l => l.firstVisitedThisYear
            ).length,
            newCities: cities.filter(
                l => l.firstVisitedThisYear
            ).length,
            newStates: states.filter(
                l => l.firstVisitedThisYear
            ).length
        };

        annual.push({
            year,
            summary,
            showIds: [...ids],
            songs,
            originals,
            covers,
            fullDebuts,
            referenceDebuts,
            bustouts: rankedBustouts,
            completedGaps: yearGaps.filter(
                g => g.gap !== null
            ),
            jams: mostJammed,
            teases: mostTeased,
            hostedJams,
            hostedTeases,
            positions: positional,
            pairings: annualPairings,
            sequences: annualSequences,
            sandwiches: annualSandwiches,
            sandwichHosts,
            venues,
            cities,
            states,
            droppedSongs,
            highlights: {
                mostPlayedOriginal: originals[0] || null,
                mostPlayedCover: covers[0] || null,
                biggestBustout: rankedBustouts[0] || null,
                mostJammedSong: mostJammed[0] || null,
                mostTeasedSong: mostTeased[0] || null,
                mostVisitedVenue: venues[0] || null
            }
        });
    }

    return {
        schemaVersion: 1,
        years: annual
    };
}

module.exports = { buildAnnualStatistics };
