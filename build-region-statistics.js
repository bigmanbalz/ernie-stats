const {
    getLocationKeys,
    buildLocationStatistics
} = require('./build-location-statistics');

function validateRegions(config, shows) {
    if (
        !config ||
        config.schemaVersion !== 1 ||
        !Array.isArray(config.regions)
    ) {
        throw new Error('Invalid region configuration');
    }

    const knownCities = new Set(
        shows.map(s => getLocationKeys(s.venue).city)
    );

    const ids = new Set();
    const names = new Set();
    const warnings = [];

    for (const region of config.regions) {
        if (
            typeof region.id !== 'string' ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(region.id)
        ) {
            throw new Error('Invalid region ID');
        }

        if (
            typeof region.name !== 'string' ||
            !region.name.trim()
        ) {
            throw new Error('Invalid region name');
        }

        const name = region.name.trim().toLowerCase();

        if (ids.has(region.id)) {
            throw new Error(
                'Duplicate region ID: ' + region.id
            );
        }

        if (names.has(name)) {
            throw new Error(
                'Duplicate region name: ' + region.name
            );
        }

        ids.add(region.id);
        names.add(name);

        if (
            !Array.isArray(region.cities) ||
            !region.cities.length
        ) {
            throw new Error(
                'Region requires at least one city'
            );
        }

        const members = new Set();

        for (const city of region.cities) {
            if (
                !Array.isArray(city) ||
                city.length !== 2 ||
                city.some(v =>
                    typeof v !== 'string' || !v.trim()
                )
            ) {
                throw new Error(
                    'Invalid city in ' + region.name
                );
            }

            const key = JSON.stringify(city);

            if (members.has(key)) {
                throw new Error(
                    'Duplicate city in ' + region.name
                );
            }

            members.add(key);

            if (!knownCities.has(key)) {
                warnings.push({
                    regionId: region.id,
                    city,
                    reason: 'no-documented-shows'
                });
            }
        }
    }

    return { valid: true, warnings };
}

function buildRegionStatistics(
    shows,
    performanceStatistics,
    gapStatistics,
    config
) {
    const validation = validateRegions(config, shows);
    const regions = [];
    const assignedCities = new Set();
    const assignedShows = new Set();

    const performancesByShow = new Map();
    const gapsByShow = new Map();

    for (const p of performanceStatistics.performances) {
        if (!performancesByShow.has(p.showId)) {
            performancesByShow.set(p.showId, []);
        }

        performancesByShow.get(p.showId).push(p);
    }

    for (const g of gapStatistics.performanceGaps) {
        if (!gapsByShow.has(g.showId)) {
            gapsByShow.set(g.showId, []);
        }

        gapsByShow.get(g.showId).push(g);
    }

    for (const region of config.regions) {
        const cityKeys = new Set(
            region.cities.map(c => JSON.stringify(c))
        );

        for (const key of cityKeys) {
            assignedCities.add(key);
        }

        const localShows = shows.filter(
            show => cityKeys.has(
                getLocationKeys(show.venue).city
            )
        );

        const showIds = new Set(
            localShows.map(s => s.showId)
        );

        for (const id of showIds) {
            assignedShows.add(id);
        }

        const syntheticShows = localShows.map(show => ({
            ...show,
            venue: {
                ...show.venue,
                city: {
                    ...show.venue.city,
                    stateCode: '__REGION__',
                    state: region.name
                }
            }
        }));

        const syntheticById = new Map(
            syntheticShows.map(s => [s.showId, s])
        );

        const localPerformances = localShows.flatMap(
            s => performancesByShow.get(s.showId) || []
        );

        const localGaps = localShows.flatMap(
            s => gapsByShow.get(s.showId) || []
        );

        const calculationShows = shows.map(
            s => syntheticById.get(s.showId) || s
        );

        const result = buildLocationStatistics(
            calculationShows,
            {
                ...performanceStatistics,
                performances: localPerformances
            },
            {
                ...gapStatistics,
                performanceGaps: localGaps
            }
        );

        const aggregate = result.states.find(
            s => s.stateCode === '__REGION__'
        );

        const actualShows = new Map(
            localShows.map(s => [s.showId, s])
        );

        function restoreVisit(visit) {
            if (!visit) return null;

            return {
                ...visit,
                venue: actualShows.get(
                    visit.showId
                ).venue
            };
        }

        const venueKeys = new Set(
            localShows.map(
                s => getLocationKeys(s.venue).venue
            )
        );

        const actualCityKeys = new Set(
            localShows.map(
                s => getLocationKeys(s.venue).city
            )
        );

        const stateCodes = [...new Set(
            localShows.map(s => s.venue.city.stateCode)
        )].sort();

        regions.push({
            ...(aggregate || {
                showCount: 0,
                completeShows: 0,
                partialShows: 0,
                missingShows: 0,
                showIds: [],
                shows: [],
                songs: [],
                years: {},
                debuts: [],
                debutCount: 0,
                uniqueSongs: 0,
                uniqueOriginals: 0,
                uniqueCovers: 0,
                totalSongPlays: 0,
                firstVisit: null,
                lastVisit: null,
                showsSinceLastVisit: null
            }),
            locationKey: region.id,
            regionId: region.id,
            type: 'region',
            name: region.name,
            stateCode: null,
            stateCodes,
            cityName: null,
            configuredCities: region.cities,
            venues: [...venueKeys],
            cities: [...actualCityKeys],
            venueCount: venueKeys.size,
            cityCount: actualCityKeys.size,
            shows: (aggregate?.shows || [])
                .map(restoreVisit),
            firstVisit: restoreVisit(
                aggregate?.firstVisit
            ),
            lastVisit: restoreVisit(
                aggregate?.lastVisit
            ),
            songs: (aggregate?.songs || []).map(s => ({
                ...s,
                history: s.history.map(restoreVisit),
                firstPlayed: restoreVisit(s.firstPlayed),
                lastPlayed: restoreVisit(s.lastPlayed)
            }))
        });
    }

    regions.sort((a, b) =>
        b.showCount - a.showCount ||
        a.name.localeCompare(b.name)
    );

    const knownCities = [...new Set(
        shows.map(s => getLocationKeys(s.venue).city)
    )].sort();

    return {
        schemaVersion: 1,
        regions,
        unassignedCities: knownCities
            .filter(key => !assignedCities.has(key))
            .map(key => JSON.parse(key)),
        warnings: validation.warnings,
        summary: {
            totalRegions: regions.length,
            uniqueAssignedShows: assignedShows.size,
            unassignedShows:
                shows.length - assignedShows.size,
            totalRegionalVisits: regions.reduce(
                (n, r) => n + r.showCount, 0
            ),
            assignedCities: knownCities.filter(
                key => assignedCities.has(key)
            ).length,
            unassignedCities: knownCities.filter(
                key => !assignedCities.has(key)
            ).length
        }
    };
}

module.exports = {
    validateRegions,
    buildRegionStatistics
};
