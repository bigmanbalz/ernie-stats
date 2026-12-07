function getLocationKeys(venue) {
    const city = venue.city;
    const state = city.stateCode;
    const cityKey = JSON.stringify([city.name, state]);

    return {
        venue: JSON.stringify([
            venue.name, city.name, state
        ]),
        city: cityKey,
        state
    };
}

function buildLocationStatistics(
    shows,
    performanceStatistics,
    gapStatistics
) {
    const maps = {
        venue: new Map(),
        city: new Map(),
        state: new Map()
    };

    const showIndex = new Map(
        shows.map((show, i) => [show.showId, i])
    );

    const performancesByShow = new Map();
    const debutsByShow = new Map();

    for (const performance of
        performanceStatistics.performances
    ) {
        if (!performancesByShow.has(performance.showId)) {
            performancesByShow.set(performance.showId, []);
        }

        performancesByShow
            .get(performance.showId)
            .push(performance);
    }

    for (const debut of gapStatistics.performanceGaps) {
        if (!debut.debut) continue;

        if (!debutsByShow.has(debut.showId)) {
            debutsByShow.set(debut.showId, []);
        }

        debutsByShow.get(debut.showId).push(debut);
    }

    const globalSongs = new Map(
        gapStatistics.songs.map(s => [
            s.identityKey, s
        ])
    );

    function getLocation(type, key, show) {
        const map = maps[type];

        if (!map.has(key)) {
            const venue = show.venue;
            const city = venue.city;

            map.set(key, {
                locationKey: key,
                type,
                name:
                    type === 'venue' ? venue.name :
                    type === 'city' ? city.name :
                    city.state || city.stateCode,
                stateCode: city.stateCode,
                cityName:
                    type === 'state' ? null : city.name,
                showCount: 0,
                completeShows: 0,
                partialShows: 0,
                missingShows: 0,
                showIds: [],
                shows: [],
                venues: new Set(),
                cities: new Set(),
                years: {},
                songs: new Map(),
                debuts: [],
                firstVisit: null,
                lastVisit: null
            });
        }

        return map.get(key);
    }

    for (const show of shows) {
        const keys = getLocationKeys(show.venue);

        const entries = show.sets.flatMap(
            set => set.entries
        );

        const categories = new Map();

        for (const entry of entries) {
            if (entry.eligibility.fullPerformance) {
                if (!categories.has(entry.identityKey)) {
                    categories.set(
                        entry.identityKey, new Set()
                    );
                }

                categories.get(entry.identityKey)
                    .add(entry.category);
            }
        }

        const visit = {
            showId: show.showId,
            showIndex: showIndex.get(show.showId),
            eventDate: show.eventDate,
            chronologicalDate: show.chronologicalDate,
            venue: show.venue,
            completeness: show.completeness.status,
            sourceUrl: show.sourceUrl
        };

        const year = show.chronologicalDate.slice(0, 4);

        for (const type of ['venue', 'city', 'state']) {
            const location = getLocation(
                type, keys[type], show
            );

            const localIndex = location.showCount;

            location.showCount++;
            location.showIds.push(show.showId);
            location.shows.push(visit);

            if (visit.completeness === 'complete') {
                location.completeShows++;
            } else if (visit.completeness === 'partial') {
                location.partialShows++;
            } else {
                location.missingShows++;
            }

            location.venues.add(keys.venue);
            location.cities.add(keys.city);

            location.years[year] =
                (location.years[year] || 0) + 1;

            if (!location.firstVisit) {
                location.firstVisit = visit;
            }

            location.lastVisit = visit;

            location.debuts.push(
                ...(debutsByShow.get(show.showId) || [])
            );

            for (const performance of
                performancesByShow.get(show.showId) || []
            ) {
                const key = performance.identityKey;

                if (!location.songs.has(key)) {
                    location.songs.set(key, {
                        identityKey: key,
                        title: performance.title,
                        categories: new Set(),
                        playCount: 0,
                        showCount: 0,
                        history: [],
                        completedGaps: [],
                        firstPlayed: null,
                        lastPlayed: null,
                        lastLocalIndex: null
                    });
                }

                const song = location.songs.get(key);

                for (const category of
                    categories.get(key) || []
                ) {
                    song.categories.add(category);
                }

                if (song.lastLocalIndex !== null) {
                    song.completedGaps.push(
                        localIndex -
                        song.lastLocalIndex - 1
                    );
                }

                song.playCount += performance.playCount;
                song.showCount++;

                const record = {
                    ...visit,
                    performanceId:
                        performance.performanceId,
                    localShowIndex: localIndex,
                    localPlayNumber: song.playCount,
                    segmentCount: performance.segmentCount,
                    splitPerformance:
                        performance.splitPerformance,
                    totalSplits: performance.totalSplits
                };

                song.history.push(record);

                if (!song.firstPlayed) {
                    song.firstPlayed = record;
                }

                song.lastPlayed = record;
                song.lastLocalIndex = localIndex;
            }
        }
    }

    function finalize(location) {
        const songs = [...location.songs.values()]
            .map(song => {
                const global = globalSongs.get(
                    song.identityKey
                );

                const gaps = song.completedGaps;

                return {
                    ...song,
                    categories: [...song.categories],
                    allTimePlayCount: global.playCount,
                    localCurrentGap:
                        location.showCount -
                        song.lastLocalIndex - 1,
                    allShowsSincePlayedHere:
                        shows.length - 1 -
                        song.lastPlayed.showIndex,
                    allTimeCurrentGap:
                        global.currentGap,
                    localPreviousGap:
                        gaps.length
                            ? gaps[gaps.length - 1]
                            : null,
                    localAverageGapExact:
                        gaps.length
                            ? gaps.reduce(
                                (a, b) => a + b, 0
                            ) / gaps.length
                            : null,
                    localAverageGap:
                        gaps.length
                            ? Math.round(
                                gaps.reduce(
                                    (a, b) => a + b, 0
                                ) / gaps.length * 10
                            ) / 10
                            : null,
                    localLongestGap:
                        gaps.length
                            ? Math.max(...gaps)
                            : null,
                    exclusiveToLocation:
                        song.playCount === global.playCount
                };
            })
            .sort((a, b) =>
                b.playCount - a.playCount ||
                a.title.localeCompare(b.title)
            );

        return {
            ...location,
            venues: [...location.venues],
            cities: [...location.cities],
            songs,
            uniqueSongs: songs.length,
            uniqueOriginals: songs.filter(
                s => s.categories.includes('original')
            ).length,
            uniqueCovers: songs.filter(
                s => s.categories.includes('cover')
            ).length,
            totalSongPlays: songs.reduce(
                (n, s) => n + s.playCount, 0
            ),
            venueCount: location.venues.size,
            cityCount: location.cities.size,
            debutCount: location.debuts.length,
            showsSinceLastVisit:
                shows.length - 1 -
                location.lastVisit.showIndex
        };
    }

    function finalizeMap(map) {
        return [...map.values()]
            .map(finalize)
            .sort((a, b) =>
                b.showCount - a.showCount ||
                a.name.localeCompare(b.name)
            );
    }

    const venues = finalizeMap(maps.venue);
    const cities = finalizeMap(maps.city);
    const states = finalizeMap(maps.state);

    return {
        schemaVersion: 1,
        venues,
        cities,
        states,
        summary: {
            totalShows: shows.length,
            uniqueVenues: venues.length,
            uniqueCities: cities.length,
            uniqueStates: states.length
        }
    };
}

module.exports = {
    getLocationKeys,
    buildLocationStatistics
};
