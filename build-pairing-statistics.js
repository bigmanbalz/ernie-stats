function buildPairingStatistics(shows) {
    const occurrences = [];
    const pairingMap = new Map();
    const songMap = new Map();

    function getSong(entry) {
        if (!songMap.has(entry.identityKey)) {
            songMap.set(entry.identityKey, {
                identityKey: entry.identityKey,
                title: entry.title,
                followedBy: [],
                precededBy: []
            });
        }

        return songMap.get(entry.identityKey);
    }

    for (const show of shows) {
        for (const set of show.sets) {

            let previous = null;

            for (const entry of set.entries) {

                if (entry.category === 'unresolved') {
                    previous = null;
                    continue;
                }

                if (!entry.eligibility.musicalEntry) {
                    if (entry.transition?.markers?.length) {
                        previous = null;
                    }
                    continue;
                }

                if (previous) {
                    const transition = previous.transition;

                    const connected =
                        transition.eligible &&
                        transition.targetEntryId === entry.entryId;

                    const ambiguous =
                        transition.reviewReasons.length > 0 ||
                        (
                            transition.markers.length > 0 &&
                            !connected
                        );

                    const type = connected
                        ? transition.type
                        : ambiguous
                            ? 'unresolved'
                            : 'ordinary';

                    const pairingId = JSON.stringify([
                        previous.identityKey,
                        entry.identityKey
                    ]);

                    const record = {
                        occurrenceId: JSON.stringify([
                            previous.entryId,
                            entry.entryId
                        ]),
                        pairingId,
                        showId: show.showId,
                        showIndex: show.showIndex,
                        eventDate: show.eventDate,
                        chronologicalDate: show.chronologicalDate,
                        venue: show.venue,
                        sourceUrl: show.sourceUrl,
                        setIndex: set.setIndex,
                        encore: set.encore,
                        fromIdentityKey: previous.identityKey,
                        fromTitle: previous.title,
                        fromEntryId: previous.entryId,
                        toIdentityKey: entry.identityKey,
                        toTitle: entry.title,
                        toEntryId: entry.entryId,
                        type,
                        connected,
                        needsReview: ambiguous
                    };

                    occurrences.push(record);

                    if (!pairingMap.has(pairingId)) {
                        pairingMap.set(pairingId, {
                            pairingId,
                            fromIdentityKey: previous.identityKey,
                            fromTitle: previous.title,
                            toIdentityKey: entry.identityKey,
                            toTitle: entry.title,
                            count: 0,
                            ordinaryCount: 0,
                            stopStartCount: 0,
                            jammedThroughCount: 0,
                            unresolvedCount: 0,
                            segueCount: 0,
                            showIds: new Set(),
                            history: []
                        });
                    }

                    const pairing = pairingMap.get(pairingId);

                    pairing.count++;
                    pairing.showIds.add(show.showId);
                    pairing.history.push(record);

                    if (type === 'ordinary') {
                        pairing.ordinaryCount++;
                    } else if (type === 'stop-start') {
                        pairing.stopStartCount++;
                        pairing.segueCount++;
                    } else if (type === 'jammed-through') {
                        pairing.jammedThroughCount++;
                        pairing.segueCount++;
                    } else {
                        pairing.unresolvedCount++;
                    }

                    getSong(previous);
                    getSong(entry);
                }

                previous = entry;
            }
        }
    }

    const pairings = [...pairingMap.values()].map(p => ({
        ...p,
        showIds: [...p.showIds],
        showCount: p.showIds.size,
        firstOccurrence: p.history[0],
        lastOccurrence: p.history[p.history.length - 1]
    }));

    pairings.sort((a, b) =>
        b.count - a.count ||
        a.pairingId.localeCompare(b.pairingId)
    );

    for (const pairing of pairings) {
        songMap.get(pairing.fromIdentityKey)
            .followedBy.push(pairing.pairingId);

        songMap.get(pairing.toIdentityKey)
            .precededBy.push(pairing.pairingId);
    }

    const songs = [...songMap.values()].sort(
        (a, b) => a.identityKey.localeCompare(b.identityKey)
    );

    return {
        schemaVersion: 1,
        occurrences,
        pairings,
        songs,
        summary: {
            totalPairings: occurrences.length,
            uniquePairings: pairings.length,
            recurringPairings: pairings.filter(
                p => p.count >= 2
            ).length,
            ordinaryPairings: occurrences.filter(
                r => r.type === 'ordinary'
            ).length,
            stopStartSegues: occurrences.filter(
                r => r.type === 'stop-start'
            ).length,
            jammedThroughSegues: occurrences.filter(
                r => r.type === 'jammed-through'
            ).length,
            totalSegues: occurrences.filter(
                r => r.connected
            ).length,
            unresolvedTransitions: occurrences.filter(
                r => r.needsReview
            ).length,
            uniqueSeguePairings: pairings.filter(
                p => p.segueCount > 0
            ).length,
            recurringSeguePairings: pairings.filter(
                p => p.segueCount >= 2
            ).length
        }
    };
}

module.exports = { buildPairingStatistics };
