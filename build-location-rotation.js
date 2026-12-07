const { validateSongBankSettings } =
    require('./validate-song-bank-settings');

function buildLocationRotation(
    location,
    overallSongs,
    settings
) {
    validateSongBankSettings(settings);

    const config = settings.location;

    const excludedIds = new Set(
        location.showIds.slice(
            -config.recentExclusion
        )
    );

    const rotationIds = new Set(
        location.showIds.slice(
            -config.rotationWindow
        )
    );

    const fallingOutIds = new Set(
        [...rotationIds].filter(
            id => !excludedIds.has(id)
        )
    );

    const localMap = new Map(
        location.songs.map(s => [
            s.identityKey, s
        ])
    );

    const songs = overallSongs.map(global => {
        const local = localMap.get(
            global.identityKey
        );

        const history = local?.history || [];

        const recentVisits = new Set(
            history.filter(h =>
                excludedIds.has(h.showId)
            ).map(h => h.showId)
        );

        const rotationVisits = new Set(
            history.filter(h =>
                rotationIds.has(h.showId)
            ).map(h => h.showId)
        );

        const fallingOutVisits = new Set(
            history.filter(h =>
                fallingOutIds.has(h.showId)
            ).map(h => h.showId)
        );

        const localPlays = local?.playCount || 0;

        const localShowsPlayed = new Set(
            history.map(h => h.showId)
        ).size;

        const localCurrentGap =
            local?.localCurrentGap ?? null;

        const localAverageGap =
            local?.localAverageGap ?? null;

        const localAverageGapExact =
            local?.localAverageGapExact ?? null;

        const localOverdueFactor =
            localShowsPlayed >= 2 &&
            Number.isFinite(localAverageGapExact) &&
            localAverageGapExact > 0
                ? localCurrentGap / localAverageGapExact
                : null;

        const allShowsSincePlayedHere =
            local?.allShowsSincePlayedHere ?? null;

        const onceHereScore =
            localPlays === 1
                ? allShowsSincePlayedHere *
                    global.allTimePlays
                : null;

        return {
            identityKey: global.identityKey,
            title: global.title,
            categories: global.categories,

            allTimePlays: global.allTimePlays,
            allTimeCurrentGap: global.currentGap,
            allTimeAverageGap: global.averageGap,
            allTimeAverageGapExact: global.averageGapExact,
            overallOverdueFactor:
                global.overdueFactor,

            overallRotationPlays:
                global.rotationPlays,

            localPlays,
            localShowsPlayed,
            localCurrentGap,
            localAverageGap,
            localAverageGapExact,
            localOverdueFactor,
            allShowsSincePlayedHere,
            onceHereScore,

            localLongestGap:
                local?.localLongestGap ?? null,

            lastPlayedHere:
                local?.lastPlayed || null,

            lastPlayedAnywhere: {
                showId: global.lastPlayedShowId,
                eventDate: global.lastPlayedDate,
                venue: global.lastPlayedVenue
            },

            recentVisitPlays: recentVisits.size,
            rotationVisitPlays: rotationVisits.size,
            fallingOutPlays: fallingOutVisits.size,

            recentVisitIds: [...recentVisits],
            rotationVisitIds: [...rotationVisits],
            fallingOutVisitIds: [...fallingOutVisits]
        };
    });

    function ranked(filter, primary, secondary) {
        return songs.filter(filter).sort((a, b) =>
            (b[primary] ?? -1) -
                (a[primary] ?? -1) ||
            (b[secondary] ?? -1) -
                (a[secondary] ?? -1) ||
            a.title.localeCompare(b.title) ||
            a.identityKey.localeCompare(b.identityKey)
        );
    }

    function split(list) {
        return {
            originals: list.filter(s =>
                s.categories.includes('original')
            ),

            covers: list.filter(s =>
                s.categories.includes('cover')
            )
        };
    }

    const minimumVisits = Math.max(
        config.fallingOutMinimumVisits,
        config.recentExclusion +
            config.fallingOutMinimum
    );

    const fallingOutAvailable =
        location.showCount >= minimumVisits;

    const lists = {
        alwaysPlayedHere: split(
            ranked(
                s =>
                    s.localShowsPlayed > 0 &&
                    s.recentVisitPlays === 0,
                'localShowsPlayed',
                'allTimePlays'
            )
        ),

        recentlyFallingOut: split(
            fallingOutAvailable
                ? ranked(
                    s =>
                        s.recentVisitPlays === 0 &&
                        s.fallingOutPlays >=
                            config.fallingOutMinimum,
                    'fallingOutPlays',
                    'localShowsPlayed'
                )
                : []
        ),

        freshForHere: split(
            ranked(
                s =>
                    s.localPlays === 0 &&
                    s.overallRotationPlays >=
                        config.freshMinimum,
                'overallRotationPlays',
                'allTimePlays'
            )
        ),

        regularsNeverPlayedHere: split(
            ranked(
                s =>
                    s.localPlays === 0 &&
                    s.allTimePlays >=
                        config.neverPlayedMinimum,
                'allTimePlays',
                'allTimeCurrentGap'
            )
        ),

        overdueForReturn: split(
            ranked(
                s =>
                    s.localPlays >=
                        config.overdueMinimum &&
                    s.recentVisitPlays === 0 &&
                    s.localOverdueFactor !== null &&
                    s.localOverdueFactor > 1,
                'localOverdueFactor',
                'localCurrentGap'
            )
        ),

        onlyPlayedHereOnce: split(
            ranked(
                s => s.localPlays === 1,
                'onceHereScore',
                'allTimePlays'
            )
        )
    };

    return {
        schemaVersion: 1,

        locationKey: location.locationKey,
        type: location.type,
        name: location.name,
        stateCode: location.stateCode,

        settings: {
            ...config,
            overallRotationWindow:
                settings.overall.rotationWindow
        },

        initialResultsPerCategory:
            settings.display.initialResultsPerCategory,

        coverage: {
            totalVisits: location.showCount,
            completeSetlists: location.completeShows,
            partialSetlists: location.partialShows,
            missingSetlists: location.missingShows,

            excludedVisits: excludedIds.size,
            rotationVisits: rotationIds.size,
            fallingOutVisits: fallingOutIds.size,

            fallingOutAvailable,
            minimumVisits
        },

        windows: {
            excludedShowIds: [...excludedIds],
            rotationShowIds: [...rotationIds],
            fallingOutShowIds: [...fallingOutIds]
        },

        lists
    };
}

module.exports = { buildLocationRotation };
