function buildLocationReferenceStatistics(
    locations,
    regions,
    referenceStatistics
) {
    const referencesByShow = new Map();

    for (const occurrence of
        referenceStatistics.occurrences
    ) {
        if (!referencesByShow.has(
            occurrence.showId
        )) {
            referencesByShow.set(
                occurrence.showId, []
            );
        }

        referencesByShow.get(
            occurrence.showId
        ).push(occurrence);
    }

    function ranked(items, field) {
        return [...items]
            .filter(item => item[field] > 0)
            .sort((a, b) =>
                b[field] - a[field] ||
                a.title.localeCompare(b.title) ||
                a.identityKey.localeCompare(
                    b.identityKey
                )
            );
    }

    function buildForLocation(location) {
        const showIds = [
            ...new Set(location.showIds)
        ];

        const occurrences = showIds.flatMap(
            id => referencesByShow.get(id) || []
        );

        const songs = new Map();
        const hosts = new Map();

        let totalJams = 0;
        let totalTeases = 0;
        let genericJams = 0;
        let standaloneJams = 0;
        let embeddedJams = 0;
        let standaloneTeases = 0;
        let embeddedTeases = 0;

        for (const occurrence of occurrences) {
            const key = occurrence.identityKey;

            if (!songs.has(key)) {
                songs.set(key, {
                    identityKey: key,
                    title: occurrence.title,
                    jamCount: 0,
                    namedJamCount: 0,
                    genericJamCount: 0,
                    teaseCount: 0,
                    standaloneJamCount: 0,
                    embeddedJamCount: 0,
                    standaloneTeaseCount: 0,
                    embeddedTeaseCount: 0,
                    jamHistory: [],
                    teaseHistory: []
                });
            }

            const song = songs.get(key);

            if (occurrence.group === 'jam') {
                totalJams++;
                song.jamCount++;
                song.jamHistory.push(occurrence);

                if (occurrence.generic) {
                    genericJams++;
                    song.genericJamCount++;
                } else {
                    song.namedJamCount++;
                }

                if (
                    occurrence.mode === 'standalone'
                ) {
                    standaloneJams++;
                    song.standaloneJamCount++;
                } else {
                    embeddedJams++;
                    song.embeddedJamCount++;
                }

            } else if (
                occurrence.group === 'tease'
            ) {
                totalTeases++;
                song.teaseCount++;
                song.teaseHistory.push(occurrence);

                if (
                    occurrence.mode === 'standalone'
                ) {
                    standaloneTeases++;
                    song.standaloneTeaseCount++;
                } else {
                    embeddedTeases++;
                    song.embeddedTeaseCount++;
                }
            } else {
                throw new Error(
                    'Unknown reference group: ' +
                    occurrence.group
                );
            }

            if (!occurrence.hostIdentityKey) {
                continue;
            }

            const hostKey =
                occurrence.hostIdentityKey;

            if (!hosts.has(hostKey)) {
                hosts.set(hostKey, {
                    identityKey: hostKey,
                    title: occurrence.hostTitle,
                    hostedJamCount: 0,
                    hostedTeaseCount: 0,
                    hostedJams: [],
                    hostedTeases: []
                });
            }

            const host = hosts.get(hostKey);

            if (occurrence.group === 'jam') {
                host.hostedJamCount++;
                host.hostedJams.push(occurrence);
            } else {
                host.hostedTeaseCount++;
                host.hostedTeases.push(occurrence);
            }
        }

        const songRecords = [...songs.values()]
            .map(song => ({
                ...song,

                firstJam:
                    song.jamHistory[0] || null,

                lastJam:
                    song.jamHistory[
                        song.jamHistory.length - 1
                    ] || null,

                firstTease:
                    song.teaseHistory[0] || null,

                lastTease:
                    song.teaseHistory[
                        song.teaseHistory.length - 1
                    ] || null
            }))
            .sort((a, b) =>
                a.title.localeCompare(b.title) ||
                a.identityKey.localeCompare(
                    b.identityKey
                )
            );

        const hostRecords = [...hosts.values()]
            .sort((a, b) =>
                a.title.localeCompare(b.title) ||
                a.identityKey.localeCompare(
                    b.identityKey
                )
            );

        function leaderboard(items, field) {
            return ranked(items, field)
                .map(item => ({
                    identityKey: item.identityKey,
                    title: item.title,
                    count: item[field]
                }));
        }

        return {
            locationKey: location.locationKey,
            type: location.type,
            name: location.name,
            stateCode: location.stateCode,

            coverage: {
                totalShows: location.showCount,
                completeShows: location.completeShows,
                partialShows: location.partialShows,
                missingShows: location.missingShows
            },

            summary: {
                totalOccurrences:
                    occurrences.length,

                totalJams,
                totalTeases,
                genericJams,

                namedJams:
                    totalJams - genericJams,

                standaloneJams,
                embeddedJams,
                standaloneTeases,
                embeddedTeases,

                uniqueJammedSongs:
                    songRecords.filter(s =>
                        s.namedJamCount > 0
                    ).length,

                uniqueTeasedSongs:
                    songRecords.filter(s =>
                        s.teaseCount > 0
                    ).length
            },

            songs: songRecords,
            hosts: hostRecords,

            leaderboards: {
                mostJammedSongs: leaderboard(
                    songRecords,
                    'namedJamCount'
                ),

                mostTeasedSongs: leaderboard(
                    songRecords,
                    'teaseCount'
                ),

                mostJamsHosted: leaderboard(
                    hostRecords,
                    'hostedJamCount'
                ),

                mostTeasesHosted: leaderboard(
                    hostRecords,
                    'hostedTeaseCount'
                )
            }
        };
    }

    return {
        schemaVersion: 1,

        venues:
            locations.venues.map(buildForLocation),

        cities:
            locations.cities.map(buildForLocation),

        states:
            locations.states.map(buildForLocation),

        regions:
            regions.regions.map(buildForLocation)
    };
}

module.exports = {
    buildLocationReferenceStatistics
};
