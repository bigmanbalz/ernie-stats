const { validateSongBankSettings } =
    require('./validate-song-bank-settings');

function buildOverallRotation(
    shows,
    performanceStatistics,
    gapStatistics,
    settings
) {
    validateSongBankSettings(settings);

    const config = settings.overall;

    const excludedShows = shows.slice(
        -config.recentExclusion
    );

    const rotationShows = shows.slice(
        -config.rotationWindow
    );

    const excludedIds = new Set(
        excludedShows.map(s => s.showId)
    );

    const rotationIds = new Set(
        rotationShows.map(s => s.showId)
    );

    const fallingOutIds = new Set(
        rotationShows.filter(
            s => !excludedIds.has(s.showId)
        ).map(s => s.showId)
    );

    const categories = new Map();

    for (const show of shows) {
        for (const set of show.sets) {
            for (const entry of set.entries) {
                if (!entry.eligibility.fullPerformance) {
                    continue;
                }

                if (!categories.has(entry.identityKey)) {
                    categories.set(
                        entry.identityKey, new Set()
                    );
                }

                categories.get(entry.identityKey)
                    .add(entry.category);
            }
        }
    }

    const gapMap = new Map(
        gapStatistics.songs.map(s => [
            s.identityKey, s
        ])
    );

    const songMap = new Map();

    for (const p of performanceStatistics.performances) {
        if (!songMap.has(p.identityKey)) {
            songMap.set(p.identityKey, {
                identityKey: p.identityKey,
                title: p.title,
                recentPlays: 0,
                rotationPlays: 0,
                fallingOutPlays: 0,
                recentShowIds: [],
                rotationShowIds: [],
                fallingOutShowIds: []
            });
        }

        const song = songMap.get(p.identityKey);

        if (excludedIds.has(p.showId)) {
            song.recentPlays += p.playCount;
            song.recentShowIds.push(p.showId);
        }

        if (rotationIds.has(p.showId)) {
            song.rotationPlays += p.playCount;
            song.rotationShowIds.push(p.showId);
        }

        if (fallingOutIds.has(p.showId)) {
            song.fallingOutPlays += p.playCount;
            song.fallingOutShowIds.push(p.showId);
        }
    }

    const songs = [...songMap.values()].map(s => {
        const gap = gapMap.get(s.identityKey);

        if (!gap) {
            throw new Error(
                'Missing gap statistics for ' + s.title
            );
        }

        const averageGap = gap.averageGap;
        const averageGapExact = gap.averageGapExact;

        const overdueFactor =
            Number.isFinite(averageGapExact) &&
            averageGapExact > 0
                ? gap.currentGap / averageGapExact
                : null;

        return {
            ...s,
            categories: [
                ...(categories.get(s.identityKey) || [])
            ].sort(),

            allTimePlays: gap.playCount,
            currentGap: gap.currentGap,
            currentGapStatus: gap.currentGapStatus,
            averageGap,
            averageGapExact,
            overdueFactor,

            lastPlayedDate: gap.lastDate,
            lastPlayedShowId: gap.lastShowId,
            lastPlayedVenue: gap.lastVenue
        };
    });

    function ranked(filter, primary, secondary) {
        return songs.filter(filter).sort((a, b) =>
            b[primary] - a[primary] ||
            b[secondary] - a[secondary] ||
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

    const lists = {
        mostPlayedNotRecentlyPlayed: split(
            ranked(
                s => s.recentPlays === 0,
                'allTimePlays',
                'currentGap'
            )
        ),

        recentlyFallingOut: split(
            ranked(
                s =>
                    s.recentPlays === 0 &&
                    s.fallingOutPlays >=
                        config.fallingOutMinimum,
                'fallingOutPlays',
                'allTimePlays'
            )
        ),

        mostPlayedInRecentShows: split(
            ranked(
                s => s.rotationPlays > 0,
                'rotationPlays',
                'allTimePlays'
            )
        ),

        longLostRegulars: split(
            ranked(
                s =>
                    s.rotationPlays === 0 &&
                    s.allTimePlays >=
                        config.longLostMinimum,
                'currentGap',
                'allTimePlays'
            )
        ),

        overdueForReturn: split(
            ranked(
                s =>
                    s.recentPlays === 0 &&
                    s.allTimePlays >=
                        config.overdueMinimum &&
                    s.overdueFactor !== null &&
                    s.overdueFactor > 1,
                'overdueFactor',
                'currentGap'
            )
        ),

        forgottenGems: split(
            ranked(
                s =>
                    s.rotationPlays === 0 &&
                    s.allTimePlays >=
                        config.forgottenMinimum &&
                    s.allTimePlays <
                        config.longLostMinimum,
                'currentGap',
                'allTimePlays'
            )
        )
    };

    return {
        schemaVersion: 1,
        settings: { ...config },

        initialResultsPerCategory:
            settings.display.initialResultsPerCategory,

        coverage: {
            totalShows: shows.length,
            excludedShows: excludedShows.length,
            rotationShows: rotationShows.length,
            fallingOutShows: fallingOutIds.size,

            missingSetlistsInRotation:
                rotationShows.filter(s =>
                    s.completeness.status === 'missing'
                ).length,

            partialSetlistsInRotation:
                rotationShows.filter(s =>
                    s.completeness.status === 'partial'
                ).length
        },

        windows: {
            excludedShowIds: [...excludedIds],
            rotationShowIds: [...rotationIds],
            fallingOutShowIds: [...fallingOutIds]
        },

        songInventory: songs,
        lists
    };
}

module.exports = { buildOverallRotation };
