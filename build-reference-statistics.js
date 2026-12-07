const teaseTypes = new Set([
    'tease',
    'quote',
    'excerpt',
    'fakeout',
    'ending'
]);

function buildReferenceStatistics(shows) {
    const occurrences = [];
    const songMap = new Map();
    const hostMap = new Map();
    const debuts = [];

    function getSong(identityKey, title) {
        if (!songMap.has(identityKey)) {
            songMap.set(identityKey, {
                identityKey,
                title,
                jamCount: 0,
                teaseCount: 0,
                standaloneJamCount: 0,
                embeddedJamCount: 0,
                standaloneTeaseCount: 0,
                embeddedTeaseCount: 0,
                teaseTypes: {},
                jamHistory: [],
                teaseHistory: [],
                firstJam: null,
                lastJam: null,
                firstTease: null,
                lastTease: null
            });
        }

        return songMap.get(identityKey);
    }

    function addOccurrence(show, entry, details) {
        const group = details.type === 'jam'
            ? 'jam'
            : teaseTypes.has(details.type)
                ? 'tease'
                : null;

        if (!group) {
            throw new Error(
                'Unknown reference type: ' + details.type
            );
        }

        if (!details.identityKey) {
            throw new Error(
                'Missing reference identity: ' + entry.entryId
            );
        }

        const record = {
            occurrenceId: details.occurrenceId,
            identityKey: details.identityKey,
            title: details.title,
            group,
            type: details.type,
            mode: details.mode,
            generic: Boolean(details.generic),
            showId: show.showId,
            showIndex: show.showIndex,
            eventDate: show.eventDate,
            chronologicalDate: show.chronologicalDate,
            venue: show.venue,
            sourceUrl: show.sourceUrl,
            setIndex: entry.setIndex,
            entryIndex: entry.entryIndex,
            entryId: entry.entryId,
            hostIdentityKey: details.hostIdentityKey,
            hostTitle: details.hostTitle,
            sourceTitle: entry.sourceTitle,
            sourceInfo: entry.sourceInfo,
            sourceClause: details.sourceClause || null,
            notes: details.notes || null,
            fullPerformanceCredit: false,
            songGapReset: false,
            debut: false
        };

        const song = getSong(
            record.identityKey, record.title
        );

        if (group === 'jam') {
            record.debut = song.jamCount === 0;

            song.jamCount++;
            song.jamHistory.push(record);

            if (record.mode === 'standalone') {
                song.standaloneJamCount++;
            } else {
                song.embeddedJamCount++;
            }

            if (record.debut) song.firstJam = record;
            song.lastJam = record;

        } else {
            record.debut = song.teaseCount === 0;

            song.teaseCount++;
            song.teaseHistory.push(record);

            if (record.mode === 'standalone') {
                song.standaloneTeaseCount++;
            } else {
                song.embeddedTeaseCount++;
            }

            song.teaseTypes[record.type] =
                (song.teaseTypes[record.type] || 0) + 1;

            if (record.debut) song.firstTease = record;
            song.lastTease = record;
        }

        occurrences.push(record);

        if (record.debut && !record.generic) {
            debuts.push(record);
        }

        if (
            record.mode === 'embedded' &&
            record.hostIdentityKey
        ) {
            const key = record.hostIdentityKey;

            if (!hostMap.has(key)) {
                hostMap.set(key, {
                    identityKey: key,
                    title: record.hostTitle,
                    hostedJamCount: 0,
                    hostedTeaseCount: 0,
                    hostedJams: [],
                    hostedTeases: []
                });
            }

            const host = hostMap.get(key);

            if (group === 'jam') {
                host.hostedJamCount++;
                host.hostedJams.push(record);
            } else {
                host.hostedTeaseCount++;
                host.hostedTeases.push(record);
            }
        }
    }

    for (const show of shows) {
        for (const set of show.sets) {
            for (const entry of set.entries) {

                if (
                    entry.eligibility.standaloneMusicalEntry
                ) {
                    const generic =
                        entry.category === 'jam' &&
                        entry.subtype === 'generic';

                    let type = entry.category;

                    if (entry.category === 'tease') {
                        type = entry.subtype || 'tease';
                    }

                    addOccurrence(show, entry, {
                        occurrenceId:
                            entry.entryId + ':standalone',
                        identityKey:
                            entry.parentIdentityKey ||
                            entry.identityKey,
                        title:
                            entry.parentTitle || entry.title,
                        type,
                        mode: 'standalone',
                        generic,
                        hostIdentityKey: null,
                        hostTitle: null,
                        notes: entry.notes
                    });
                }

                for (const reference of entry.references || []) {
                    addOccurrence(show, entry, {
                        occurrenceId: reference.referenceId,
                        identityKey: reference.identityKey,
                        title: reference.title,
                        type: reference.type,
                        mode: 'embedded',
                        generic: false,
                        hostIdentityKey:
                            entry.identityKey || null,
                        hostTitle: entry.title,
                        sourceClause: reference.sourceClause,
                        notes: reference.notes
                    });
                }
            }
        }
    }

    const songs = [...songMap.values()].sort(
        (a, b) => a.identityKey.localeCompare(b.identityKey)
    );

    const hosts = [...hostMap.values()].sort(
        (a, b) => a.identityKey.localeCompare(b.identityKey)
    );

    const jams = occurrences.filter(
        r => r.group === 'jam'
    );

    const teases = occurrences.filter(
        r => r.group === 'tease'
    );

    const countByType = {};

    for (const record of teases) {
        countByType[record.type] =
            (countByType[record.type] || 0) + 1;
    }

    return {
        schemaVersion: 1,
        songs,
        hosts,
        occurrences,
        debuts,
        summary: {
            totalOccurrences: occurrences.length,
            totalJams: jams.length,
            totalTeases: teases.length,
            genericJams: jams.filter(
                r => r.generic
            ).length,
            namedJams: jams.filter(
                r => !r.generic
            ).length,
            standaloneJams: jams.filter(
                r => r.mode === 'standalone'
            ).length,
            embeddedJams: jams.filter(
                r => r.mode === 'embedded'
            ).length,
            standaloneTeases: teases.filter(
                r => r.mode === 'standalone'
            ).length,
            embeddedTeases: teases.filter(
                r => r.mode === 'embedded'
            ).length,
            teaseTypes: countByType,
            uniqueJammedIdentities: songs.filter(
                s => s.jamCount > 0
            ).length,
            uniqueTeasedIdentities: songs.filter(
                s => s.teaseCount > 0
            ).length,
            jamDebuts: debuts.filter(
                r => r.group === 'jam'
            ).length,
            teaseDebuts: debuts.filter(
                r => r.group === 'tease'
            ).length
        }
    };
}

module.exports = { buildReferenceStatistics };
