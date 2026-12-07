function buildSequenceStatistics(shows, pairingStatistics) {
    const sequenceMap = new Map();
    const sandwichMap = new Map();
    const sandwichOccurrences = [];

    const pairingIndex = new Map(
        pairingStatistics.occurrences.map(p => [
            JSON.stringify([
                p.fromEntryId,
                p.toEntryId
            ]),
            p
        ])
    );

    function getConnection(a, b) {
        return pairingIndex.get(
            JSON.stringify([a.entryId, b.entryId])
        ) || null;
    }

    function makeRecord(show, set, entries, connections) {
        const identities = entries.map(e => e.identityKey);
        const titles = entries.map(e => e.title);
        const entryIds = entries.map(e => e.entryId);

        const transitionTypes = connections.map(
            p => p.type
        );

        const connected = connections.every(
            p => p.connected
        );

        const display = titles.map((title, i) => {
            if (i === 0) return title;

            const type = transitionTypes[i - 1];

            const separator =
                type === 'jammed-through' ? ' -> ' :
                type === 'stop-start' ? ' > ' :
                type === 'unresolved' ? ' ? ' :
                ', ';

            return separator + title;
        }).join('');

        return {
            occurrenceId: JSON.stringify(entryIds),
            sequenceId: JSON.stringify(identities),
            identityKeys: identities,
            titles,
            entryIds,
            transitionTypes,
            display,
            length: entries.length,
            connected,
            fullyJammedThrough: connections.every(
                p => p.type === 'jammed-through'
            ),
            needsReview: connections.some(
                p => p.needsReview
            ),
            showId: show.showId,
            showIndex: show.showIndex,
            eventDate: show.eventDate,
            chronologicalDate: show.chronologicalDate,
            venue: show.venue,
            sourceUrl: show.sourceUrl,
            setIndex: set.setIndex,
            encore: set.encore
        };
    }

    function addToMap(map, record) {
        const key = record.sequenceId;

        if (!map.has(key)) {
            map.set(key, {
                sequenceId: key,
                identityKeys: record.identityKeys,
                titles: record.titles,
                length: record.length,
                count: 0,
                connectedCount: 0,
                fullyJammedThroughCount: 0,
                unresolvedCount: 0,
                showIds: new Set(),
                history: []
            });
        }

        const group = map.get(key);

        group.count++;

        if (record.connected) {
            group.connectedCount++;
        }

        if (record.fullyJammedThrough) {
            group.fullyJammedThroughCount++;
        }

        if (record.needsReview) {
            group.unresolvedCount++;
        }

        group.showIds.add(record.showId);
        group.history.push(record);
    }

    for (const show of shows) {
        for (const set of show.sets) {

            const entries = set.entries.filter(
                e => e.eligibility.musicalEntry
            );

            for (let start = 0;
                start < entries.length;
                start++) {

                const connections = [];
                let continuouslyConnected = true;
                let sandwichReturnFound = false;

                for (let end = start + 1;
                    end < entries.length;
                    end++) {

                    const connection = getConnection(
                        entries[end - 1],
                        entries[end]
                    );

                    if (!connection) break;

                    connections.push(connection);

                    if (!connection.connected) {
                        continuouslyConnected = false;
                    }

                    const length = end - start + 1;

                    if (length >= 3) {
                        const record = makeRecord(
                            show,
                            set,
                            entries.slice(start, end + 1),
                            connections
                        );

                        addToMap(sequenceMap, record);
                    }

                    if (
                        entries[start].identityKey ===
                        entries[end].identityKey &&
                        !sandwichReturnFound
                    ) {
                        sandwichReturnFound = true;

                        if (
                            length >= 3 &&
                            continuouslyConnected &&
                            entries[start].eligibility
                                .fullPerformance &&
                            entries[end].eligibility
                                .fullPerformance
                        ) {
                            const sandwich = {
                                ...makeRecord(
                                    show,
                                    set,
                                    entries.slice(
                                        start, end + 1
                                    ),
                                    connections
                                ),
                                outerIdentityKey:
                                    entries[start].identityKey,
                                outerTitle:
                                    entries[start].title,
                                innerIdentityKeys:
                                    entries.slice(
                                        start + 1, end
                                    ).map(e => e.identityKey),
                                innerTitles:
                                    entries.slice(
                                        start + 1, end
                                    ).map(e => e.title),
                                extended: length > 3
                            };

                            sandwichOccurrences.push(
                                sandwich
                            );

                            addToMap(
                                sandwichMap, sandwich
                            );
                        }
                    }
                }
            }
        }
    }

    function finalize(map) {
        return [...map.values()].map(group => ({
            ...group,
            showIds: [...group.showIds],
            showCount: group.showIds.size,
            firstOccurrence: group.history[0],
            lastOccurrence:
                group.history[group.history.length - 1]
        })).sort((a, b) =>
            b.count - a.count ||
            b.length - a.length ||
            a.sequenceId.localeCompare(b.sequenceId)
        );
    }

    const allSequences = finalize(sequenceMap);

    const sequences = allSequences.filter(
        s => s.count >= 2
    );

    const sandwiches = finalize(sandwichMap);

    return {
        schemaVersion: 1,
        sequences,
        sandwiches,
        sandwichOccurrences,
        summary: {
            totalSandwiches:
                sandwichOccurrences.length,
            simpleSandwiches:
                sandwichOccurrences.filter(
                    s => !s.extended
                ).length,
            extendedSandwiches:
                sandwichOccurrences.filter(
                    s => s.extended
                ).length,
            uniqueSandwiches:
                sandwiches.length,
            recurringSandwiches:
                sandwiches.filter(
                    s => s.count >= 2
                ).length,
            recurringSequences:
                sequences.length,
            recurringConnectedSequences:
                sequences.filter(
                    s => s.connectedCount >= 2
                ).length,
            recurringJammedThroughSequences:
                sequences.filter(
                    s => s.fullyJammedThroughCount >= 2
                ).length,
            longestRecurringSequence:
                sequences.reduce(
                    (n, s) => Math.max(n, s.length), 0
                ),
            longestRecurringConnectedSequence:
                sequences.filter(
                    s => s.connectedCount >= 2
                ).reduce(
                    (n, s) => Math.max(n, s.length), 0
                )
        }
    };
}

module.exports = { buildSequenceStatistics };
