const assert = require('assert');
const crypto = require('crypto');

const {
    projectPublicData,
    validatePublicData
} = require('./project-public-data');

const { buildMusicalData } =
    require('./build-musical-data');

const { buildPerformanceStatistics } =
    require('./build-performance-statistics');

const { buildGapStatistics } =
    require('./build-gap-statistics');

const { buildPositionStatistics } =
    require('./build-position-statistics');

const { buildReferenceStatistics } =
    require('./build-reference-statistics');

const { buildPairingStatistics } =
    require('./build-pairing-statistics');

const { buildSequenceStatistics } =
    require('./build-sequence-statistics');

const { buildLocationStatistics } =
    require('./build-location-statistics');

const { buildRegionStatistics } =
    require('./build-region-statistics');

const { buildLocationReferenceStatistics } =
    require('./build-location-reference-statistics');

const { buildAnnualStatistics } =
    require('./build-annual-statistics');

const { buildRecordStatistics } =
    require('./build-record-statistics');

const { buildFunStatistics } =
    require('./build-fun-statistics');

const { buildOverallRotation } =
    require('./build-overall-rotation');

const { buildLocationRotation } =
    require('./build-location-rotation');

const { buildOnTheTable } =
    require('./build-on-the-table');

const { buildButtonStatistics } =
    require('./build-button-statistics');

const { buildStatisticalReviews } =
    require('./build-statistical-reviews');

const { validateSongBankSettings } =
    require('./validate-song-bank-settings');

function hash(value) {
    return crypto
        .createHash('sha256')
        .update(JSON.stringify(value))
        .digest('hex');
}

function buildStatisticalData(inputs) {

    const {
        sourceShows,
        archiveOverrides,
        referenceOverrides,
        reviewDecisions,
        regionConfig,
        homeMarket,
        songBankSettings
    } = inputs;

    assert(Array.isArray(sourceShows));
    assert(sourceShows.length > 0);

    for (const key of [
        'archiveOverrides',
        'referenceOverrides',
        'reviewDecisions',
        'regionConfig',
        'homeMarket',
        'songBankSettings'
    ]) {
        assert(
            inputs[key] &&
            typeof inputs[key] === 'object',
            'Missing configuration: ' + key
        );
    }

    validateSongBankSettings(songBankSettings);

    const inputHash = hash(inputs);

    // PHASE 2: MUSICAL DATA

    const musical = buildMusicalData(
        sourceShows,
        archiveOverrides,
        referenceOverrides,
        reviewDecisions
    );

    if (musical.reviewQueue.publicationBlocked) {
        throw new Error(
            'Musical publication blocked'
        );
    }

    const shows = musical.shows;

    const sourceEntryCount = sourceShows.reduce(
        (total, show) =>
            total + (show.sets?.set || [])
                .reduce(
                    (count, set) =>
                        count + (set.song || []).length,
                    0
                ),
        0
    );

    const entries = shows.flatMap(
        show => show.sets.flatMap(
            set => set.entries
        )
    );

    assert.strictEqual(
        shows.length,
        sourceShows.length,
        'Source show count mismatch'
    );

    assert.strictEqual(
        entries.length,
        sourceEntryCount,
        'Source entry count mismatch'
    );

    const showIds = new Set(
        shows.map(show => show.showId)
    );

    assert.strictEqual(
        showIds.size,
        shows.length,
        'Duplicate show identities'
    );

    const identityKeys = new Set(
        musical.identities.map(
            identity => identity.identityKey
        )
    );

    assert.strictEqual(
        identityKeys.size,
        musical.identities.length,
        'Duplicate musical identities'
    );

    for (const entry of entries) {
        for (const key of [
            entry.identityKey,
            entry.parentIdentityKey,
            ...entry.references.map(
                ref => ref.identityKey
            )
        ]) {
            if (key) {
                assert(
                    identityKeys.has(key),
                    'Missing identity: ' + key
                );
            }
        }

        assert(
            !entry.transition.eligible ||
            !entry.transition.reviewReasons.length,
            'Unsafe transition: ' + entry.entryId
        );
    }

    // PHASE 3: SHARED STATISTICS

    const performances =
        buildPerformanceStatistics(shows);

    const gaps =
        buildGapStatistics(shows, performances);

    const positions =
        buildPositionStatistics(shows, gaps);

    const references =
        buildReferenceStatistics(shows);

    const pairings =
        buildPairingStatistics(shows);

    const sequences =
        buildSequenceStatistics(
            shows, pairings
        );

    const locations =
        buildLocationStatistics(
            shows, performances, gaps
        );

    const regions =
        buildRegionStatistics(
            shows,
            performances,
            gaps,
            regionConfig
        );

    const locationReferences =
        buildLocationReferenceStatistics(
            locations,
            regions,
            references
        );

    const annual =
        buildAnnualStatistics(shows, {
            performances,
            gaps,
            positions,
            references,
            pairings,
            sequences
        });

    // Add annual region leaderboards using
    // the already validated regional visits.

    for (const year of annual.years) {

        const ids = new Set(year.showIds);

        year.regions = regions.regions
            .map(region => ({
                locationKey: region.locationKey,
                title: region.name,

                showIds: region.showIds.filter(
                    id => ids.has(id)
                ),

                firstVisitedThisYear:
                    region.firstVisit
                        ?.chronologicalDate
                        ?.slice(0, 4) === year.year
            }))
            .map(region => ({
                ...region,
                count: region.showIds.length
            }))
            .filter(region => region.count > 0)
            .sort((a, b) =>
                b.count - a.count ||
                a.title.localeCompare(b.title) ||
                a.locationKey.localeCompare(
                    b.locationKey
                )
            );

        year.summary.uniqueRegions =
            year.regions.length;

        year.summary.newRegions =
            year.regions.filter(
                region =>
                    region.firstVisitedThisYear
            ).length;
    }

    const records =
        buildRecordStatistics(shows, {
            performances,
            gaps,
            references,
            pairings
        });

    const fun =
        buildFunStatistics(shows, {
            performances,
            gaps,
            positions,
            pairings,
            sequences,
            records
        }, homeMarket);

    // PRIVATE BAND TOOLS

    const overallRotation =
        buildOverallRotation(
            shows,
            performances,
            gaps,
            songBankSettings
        );

    const locationRotation = {
        venues: [],
        cities: [],
        states: [],
        regions: []
    };

    for (const group of [
        'venues', 'cities', 'states', 'regions'
    ]) {
        const source = group === 'regions'
            ? regions.regions
            : locations[group];

        locationRotation[group] = source.map(
            location => buildLocationRotation(
                location,
                overallRotation.songInventory,
                songBankSettings
            )
        );
    }

    const onTheTable =
        buildOnTheTable(
            shows,
            performances,
            positions,
            overallRotation.songInventory,
            songBankSettings
        );

    const button =
        buildButtonStatistics(
            shows,
            onTheTable.entryInventory,
            songBankSettings
        );

    const reviews =
        buildStatisticalReviews(
            musical.reviewQueue,
            performances,
            sourceShows,
            reviewDecisions
        );

    if (reviews.publicationBlocked) {
        throw new Error(
            'Statistical publication blocked'
        );
    }

    // CROSS-ENGINE INTEGRITY

    const totalPlays =
        performances.summary.playCount;

    assert.strictEqual(
        gaps.songs.reduce(
            (n, song) => n + song.playCount, 0
        ),
        totalPlays
    );

    assert.strictEqual(
        annual.years.reduce(
            (n, year) =>
                n + year.summary.totalPlays,
            0
        ),
        totalPlays
    );

    assert.strictEqual(
        annual.years.reduce(
            (n, year) =>
                n + year.summary.shows,
            0
        ),
        shows.length
    );

    for (const group of [
        'venues', 'cities', 'states'
    ]) {

        assert.strictEqual(
            locations[group].reduce(
                (n, location) =>
                    n + location.showCount,
                0
            ),
            shows.length
        );

        assert.strictEqual(
            locations[group].reduce(
                (n, location) =>
                    n + location.totalSongPlays,
                0
            ),
            totalPlays
        );

        assert.strictEqual(
            locationReferences[group].reduce(
                (n, location) =>
                    n + location.summary.totalOccurrences,
                0
            ),
            references.occurrences.length
        );
    }

    assert.strictEqual(
        overallRotation.songInventory.length,
        gaps.songs.length
    );

    assert.strictEqual(
        overallRotation.songInventory.reduce(
            (n, song) => n + song.allTimePlays,
            0
        ),
        totalPlays
    );

    assert.strictEqual(
        hash(inputs),
        inputHash,
        'Source inputs were modified'
    );

    // PUBLIC AND PRIVATE OUTPUTS

    const internalPublicData = {
        schemaVersion: 1,
        shows,
        identities: musical.identities,

        statistics: {
            performances: {
                schemaVersion:
                    performances.schemaVersion,
                performances:
                    performances.performances,
                songs:
                    performances.songs,
                summary:
                    performances.summary
            },

            gaps,
            positions,
            references,
            pairings,
            sequences,
            locations,
            regions,
            locationReferences,
            annual,
            records,
            fun
        }
    };

    const publicData =
        projectPublicData(internalPublicData);

    validatePublicData(publicData);

    const archiveBuildId = hash(publicData);

    const privateData = {
        schemaVersion: 1,
        archiveBuildId,

        settings: songBankSettings,

        bandTools: {
            overallRotation,
            locationRotation,
            onTheTable,
            button
        },

        manager: {
            reviews,
            regionConfig,
            homeMarket,

            diagnostics: {
                performances:
                    performances.reviews,

                musicalEntries: entries
                    .filter(entry =>
                        entry.withheldReferences.length ||
                        entry.transition.reviewReasons.length ||
                        Object.values(
                            entry.reviewReasons
                        ).some(reasons =>
                            reasons.length
                        )
                    )
                    .map(entry => ({
                        entryId: entry.entryId,
                        showId: entry.showId,
                        sourceEntry:
                            entry.sourceEntry,
                        withheldReferences:
                            entry.withheldReferences,
                        reviewReasons:
                            entry.reviewReasons,
                        transitionReviewReasons:
                            entry.transition.reviewReasons
                    }))
            }
        }
    };

    const privateBuildId = hash(privateData);

    const buildId = hash({
        archiveBuildId,
        privateBuildId
    });

    return {
        schemaVersion: 1,

        buildId,
        archiveBuildId,
        privateBuildId,
        inputHash,

        publicData: {
            ...publicData,
            archiveBuildId
        },

        privateData: {
            ...privateData,
            privateBuildId
        },

        summary: {
            shows: shows.length,
            entries: entries.length,
            identities: musical.identities.length,
            fullSongs: gaps.songs.length,
            fullSongPlays: totalPlays,
            jams: references.summary.totalJams,
            teases: references.summary.totalTeases,
            venues: locations.venues.length,
            cities: locations.cities.length,
            states: locations.states.length,
            regions: regions.regions.length,
            years: annual.years.length,
            reviews: reviews.reviews.length
        }
    };
}

module.exports = {
    buildStatisticalData
};
