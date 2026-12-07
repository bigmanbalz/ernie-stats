const { classifyEntry } =
    require('./classify-musical-entry');

const { parsePerformanceAttributes } =
    require('./parse-performance-attributes');

const { classifyShowCompleteness } =
    require('./classify-show-completeness');

const { applyReferenceSafeguards } =
    require('./apply-reference-safeguards');

const { prepareReferenceBindings } =
    require('./prepare-reference-bindings');

const { createIdentityRegistry } =
    require('./song-identity-registry');

const { collectArchiveReviews } =
    require('./collect-archive-reviews');

const { normalizeTitle } =
    require('./resolve-song-identity');

const { buildIdentityRelationships } =
    require('./build-identity-relationships');

function buildMusicalData(
    shows,
    config = require('./database/archive-overrides.json'),
    referenceOverrides = require('./database/reference-overrides.json'),
    decisionStorage = require('./database/review-decisions.json')
) {

    if (!Array.isArray(shows)) {
        throw new Error('Invalid source database');
    }

    // Unsupported overrides must never be silently ignored.
    for (const overrides of [
        config.entryOverrides,
        referenceOverrides.annotationOverrides,
        referenceOverrides.referenceOverrides
    ]) {

        if (Object.keys(overrides || {}).length) {
            throw new Error(
                'Unsupported musical overrides present'
            );
        }
    }

    const reviewResult =
        collectArchiveReviews(
            shows,
            config,
            decisionStorage
        );

    if (reviewResult.publicationBlocked) {
        throw new Error(
            'Publication blocked: unresolved source reconciliation'
        );
    }

    const prepared =
        prepareReferenceBindings(shows);

    const registry =
        createIdentityRegistry(config.aliases || {});

    const processedShows = [];

    const transitionWarnings = new Map();

    function entryId(showId, setIndex, entryIndex) {
        return showId + ':' + setIndex + ':' + entryIndex;
    }

    for (const review of reviewResult.reviews) {

        if (review.category !== 'transition') {
            continue;
        }

        const key = entryId(
            review.showId,
            review.setIndex,
            review.entryIndex
        );

        if (!transitionWarnings.has(key)) {
            transitionWarnings.set(key, []);
        }

        transitionWarnings.get(key).push(
            review.reason
        );
    }

    function dateKey(date) {

        const [day, month, year] = date.split('-');

        return year + '-' + month + '-' + day;
    }

    const orderedShows = [...shows].sort((a, b) => {

        const dateComparison =
            dateKey(a.eventDate).localeCompare(
                dateKey(b.eventDate)
            );

        if (dateComparison !== 0) {
            return dateComparison;
        }

        const order =
            config.sameDayOrder?.[a.eventDate] || [];

        const aIndex = order.indexOf(a.id);
        const bIndex = order.indexOf(b.id);

        if (aIndex !== -1 && bIndex !== -1) {
            return aIndex - bIndex;
        }

        if (aIndex !== -1) return -1;
        if (bIndex !== -1) return 1;

        return a.id.localeCompare(b.id);
    });

    for (const [showIndex, show] of
        orderedShows.entries()) {

        const completeness =
            classifyShowCompleteness(show, config);

        const processedShow = {
            showId: show.id,
            showIndex,
            eventDate: show.eventDate,
            chronologicalDate: dateKey(show.eventDate),
            sourceUrl: show.url || null,
            sourceInfo: show.info || '',
            sourceVersionId: show.versionId || null,
            sourceLastUpdated: show.lastUpdated || null,
            venue: show.venue,
            completeness,
            sets: []
        };

        for (const [setIndex, set] of
            (show.sets?.set || []).entries()) {

            const processedSet = {
                setIndex,
                name: set.name || null,
                encore: Boolean(set.encore),
                entries: []
            };

            for (const [entryIndex, song] of
                (set.song || []).entries()) {

                const classification =
                    classifyEntry(song, config);

                const attributes =
                    parsePerformanceAttributes(
                        song.info || ''
                    );

                const id = entryId(
                    show.id,
                    setIndex,
                    entryIndex
                );

                const context = {
                    showId: show.id,
                    setIndex,
                    entryIndex,
                    sourceTitle: song.name,
                    sourceInfo: song.info || ''
                };

                const fullPerformance =
                    ['original', 'cover'].includes(
                        classification.category
                    );

                const standaloneMusicalEntry =
                    ['jam', 'tease'].includes(
                        classification.category
                    );

                const musical =
                    fullPerformance ||
                    standaloneMusicalEntry;

                let identityKey = null;
                let parentIdentityKey = null;

                if (musical) {

                    identityKey = registry.register(
                        classification.title,
                        {
                            category:
                                classification.category,
                            coverArtist:
                                classification.coverArtist,
                            occurrenceType:
                                fullPerformance
                                    ? 'full'
                                    : 'standalone-' +
                                        classification.category
                        }
                    );
                }

                if (classification.parentTitle && musical) {

                    parentIdentityKey =
                        registry.register(
                            classification.parentTitle,
                            {
                                occurrenceType:
                                    'related-' +
                                    classification.category
                            }
                        );
                }

                const interpreted =
                    classification.category === 'other'
                        ? {
                            references: [],
                            withheldReferences: [],
                            reviewReasons: []
                        }
                        : applyReferenceSafeguards(
                            context,
                            prepared.activeBindings
                        );

                const references =
                    interpreted.references.map(
                        (reference, referenceIndex) => ({

                            ...reference,

                            referenceId:
                                id + ':ref:' +
                                referenceIndex,

                            identityKey:
                                registry.register(
                                    reference.title,
                                    {
                                        occurrenceType:
                                            'embedded-' +
                                            reference.type
                                    }
                                ),

                            hostIdentityKey: identityKey,

                            fullPerformanceCredit: false
                        })
                    );

                const warnings =
                    transitionWarnings.get(id) || [];

                const processedEntry = {
                    entryId: id,
                    ...context,

                    sourceEntry: song,

                    title: classification.title,
                    category: classification.category,
                    subtype: classification.subtype,

                    identityKey,
                    parentTitle:
                        classification.parentTitle,
                    parentIdentityKey,

                    coverArtist:
                        classification.coverArtist,
                    guestArtist:
                        classification.guestArtist,

                    tape: classification.tape,

                    unfinished: attributes.unfinished,
                    incomplete: attributes.incomplete,
                    notes: attributes.notes,

                    transition: {
                        type: attributes.transition,
                        markers:
                            attributes.transitionMarkers,
                        reviewReasons: warnings,
                        eligible:
                            musical &&
                            warnings.length === 0 &&
                            attributes.transition !==
                                'unresolved' &&
                            entryIndex <
                                (set.song || []).length - 1
                    },

                    eligibility: {
                        musicalEntry: musical,
                        fullPerformance,
                        standaloneMusicalEntry,
                        songPlayCredit: fullPerformance,
                        songGapReset: fullPerformance
                    },

                    references,
                    withheldReferences:
                        interpreted.withheldReferences,

                    reviewReasons: {
                        classification:
                            classification.reviewReasons,
                        references:
                            interpreted.reviewReasons
                    }
                };

                processedSet.entries.push(
                    processedEntry
                );
            }

            // Establish verified musical connections.
            for (const [i, entry] of
                processedSet.entries.entries()) {

                let target = null;

                for (let j = i + 1;
                    j < processedSet.entries.length;
                    j++) {

                    const candidate =
                        processedSet.entries[j];

                    if (candidate.category === 'unresolved') {
                        break;
                    }

                    if (candidate.eligibility.musicalEntry) {
                        target = candidate;
                        break;
                    }

                    if (candidate.transition.markers.length) {
                        break;
                    }
                }

                entry.transition.eligible =
                    entry.eligibility.musicalEntry &&
                    entry.transition.reviewReasons.length === 0 &&
                    ['jammed-through', 'stop-start']
                        .includes(entry.transition.type) &&
                    target !== null;

                entry.transition.targetEntryId =
                    entry.transition.eligible
                        ? target.entryId
                        : null;
            }

            processedShow.sets.push(processedSet);
        }

        processedShows.push(processedShow);
    }

    return {
        schemaVersion: 1,
        shows: processedShows,
        identities: buildIdentityRelationships(
            processedShows,
            registry.getIdentities(),
            config.aliases || {}
        ),
        reviewQueue: reviewResult
    };
}

module.exports = { buildMusicalData };
