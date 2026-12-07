const { classifyEntry } =
    require('./classify-musical-entry');

const { parsePerformanceAttributes } =
    require('./parse-performance-attributes');

const { applyReferenceSafeguards } =
    require('./apply-reference-safeguards');

const { prepareReferenceBindings } =
    require('./prepare-reference-bindings');

const { classifyShowCompleteness } =
    require('./classify-show-completeness');

const { createIdentityRegistry } =
    require('./song-identity-registry');

const { createReviewQueue } =
    require('./archive-review-queue');

const { validateAliases } =
    require('./validate-song-aliases');

const { applyReviewDecisions } =
    require('./apply-review-decisions');

function collectArchiveReviews(
    shows,
    config = {},
    decisionStorage = require('./database/review-decisions.json')
) {

    const validation =
        validateAliases(config.aliases || {});

    if (!validation.valid) {
        throw new Error(validation.errors.join('; '));
    }

    const queue = createReviewQueue();

    const prepared = prepareReferenceBindings(shows);

    for (const unresolved of prepared.unresolvedBindings) {

        const binding = unresolved.binding;

        const show = shows.find(
            show => show.id === binding.showId
        );

        queue.addReview({
            ...binding,
            date: show?.eventDate,
            venue: show?.venue?.name,
            city: show?.venue?.city?.name,
            sourceUrl: show?.url,
            category: 'source-reconciliation',
            reason: unresolved.status,
            proposedInterpretation: {
                seedId: binding.seedId,
                originalBinding: binding,
                candidates: unresolved.candidates
            }
        });
    }

    const registry =
        createIdentityRegistry(config.aliases || {});

    for (const show of shows) {

        const completeness =
            classifyShowCompleteness(show, config);

        for (const reason of completeness.reviewReasons) {

            queue.addReview({
                showId: show.id,
                date: show.eventDate,
                venue: show.venue?.name,
                city: show.venue?.city?.name,
                sourceUrl: show.url,
                category: 'show-completeness',
                reason,
                proposedInterpretation: completeness
            });
        }

        const sets = show.sets?.set || [];

        for (const [setIndex, set] of sets.entries()) {

            const songs = set.song || [];

            for (const [entryIndex, song] of songs.entries()) {

                const context = {
                    showId: show.id,
                    setIndex,
                    entryIndex,
                    date: show.eventDate,
                    venue: show.venue?.name,
                    city: show.venue?.city?.name,
                    sourceTitle: song.name,
                    sourceInfo: song.info || '',
                    sourceUrl: show.url
                };

                const entry =
                    classifyEntry(song, config);

                const attributes =
                    parsePerformanceAttributes(
                        song.info
                    );

                for (const reason of entry.reviewReasons) {

                    queue.addReview({
                        ...context,
                        category: 'entry-classification',
                        reason,
                        proposedInterpretation: {
                            category: entry.category,
                            subtype: entry.subtype,
                            parentTitle: entry.parentTitle
                        }
                    });
                }

                
                const transitionReasons = [
                    ...attributes.reviewReasons
                ];

                if (
                    entryIndex === songs.length - 1 &&
                    attributes.transitionMarkers.length
                ) {
                    transitionReasons.push(
                        'end-of-set-transition'
                    );
                }

                if (
                    attributes.transitionMarkers.length &&
                    /reprise/i.test(context.sourceInfo)
                ) {
                    transitionReasons.push(
                        'possible-embedded-reprise'
                    );
                }

                for (const reason of new Set(transitionReasons)) {

                    queue.addReview({
                        ...context,
                        category: 'transition',
                        reason,
                        proposedInterpretation: {
                            transition: attributes.transition,
                            markers: attributes.transitionMarkers
                        }
                    });
                }

                if (
                    entry.category === 'original' ||
                    entry.category === 'cover'
                ) {

                    registry.register(entry.title, {
                        category: entry.category,
                        coverArtist: entry.coverArtist,
                        occurrenceType: 'full'
                    });
                }

                if (entry.category === 'other') {
                    continue;
                }

                const interpreted =
                    applyReferenceSafeguards(
                        context,
                        prepared.activeBindings
                    );

                if (interpreted.reviewReasons.length) {

                    const reasons = interpreted.reviewReasons;

                    const seedIds = [...new Set(
                        reasons
                            .map(review => review.seedId)
                            .filter(Boolean)
                    )];

                    const primary =
                        reasons.find(review => review.seedId) ||
                        reasons[0];

                    queue.addReview({
                        ...context,
                        category: 'reference-interpretation',
                        reason: primary.reason,
                        sourceClause: context.sourceInfo,
                        proposedInterpretation: {
                            seedId: seedIds[0] || null,
                            seedIds,
                            reviewReasons: reasons,
                            retainedReferences:
                                interpreted.references,
                            withheldReferences:
                                interpreted.withheldReferences,
                            originalAnnotation:
                                interpreted.sourceInfo
                        }
                    });
                }
            }
        }
    }

    for (const identity of registry.getIdentities()) {

        if (identity.categories.length > 1) {

            queue.addReview({
                category: 'song-classification',
                reason: 'conflicting-classification',
                identityKey: identity.identityKey,
                sourceTitle: identity.title,
                proposedInterpretation: {
                    categories: identity.categories,
                    coverArtists: identity.coverArtists
                }
            });
        }

        if (identity.coverArtists.length > 1) {

            queue.addReview({
                category: 'song-classification',
                reason: 'conflicting-cover-artists',
                identityKey: identity.identityKey,
                sourceTitle: identity.title,
                proposedInterpretation: {
                    coverArtists: identity.coverArtists
                }
            });
        }
    }

    const lifecycle = applyReviewDecisions(
        queue.getReviews(),
        shows,
        decisionStorage
    );

    return {
        ...lifecycle,
        reconciliation: prepared.summary,
        reconciliationHistory:
            prepared.reconciliationHistory,
        publicationBlocked:
            prepared.unresolvedBindings.length > 0
    };
}

module.exports = { collectArchiveReviews };
