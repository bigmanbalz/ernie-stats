const crypto = require('crypto');

function identifyArchiveReview(review, shows) {

    const show = shows.find(
        show => show.id === review.showId
    );

    const matches = [];

    if (
        show &&
        review.setIndex != null &&
        review.entryIndex != null
    ) {

        for (const [setIndex, set] of
            (show.sets?.set || []).entries()) {

            for (const [entryIndex, song] of
                (set.song || []).entries()) {

                if (
                    song.name === review.sourceTitle &&
                    (song.info || '') ===
                        (review.sourceInfo || '')
                ) {
                    matches.push({
                        setIndex,
                        entryIndex
                    });
                }
            }
        }
    }

    const entryBound =
        review.setIndex != null &&
        review.entryIndex != null;

    const uniqueSource =
        entryBound && matches.length === 1;

    const signature = {
        category: review.category,
        reason: review.reason,
        showId: review.showId || null,
        identityKey: review.identityKey || null,
        sourceTitle: review.sourceTitle || '',
        sourceInfo: review.sourceInfo || '',
        sourceClause: review.sourceClause || '',
        referenceTitle: review.referenceTitle || '',
        referenceType: review.referenceType || '',
        reviewReasons:
            review.proposedInterpretation
                ?.reviewReasons || [],
        seedIds:
            review.proposedInterpretation
                ?.seedIds || []
    };

    if (entryBound && !uniqueSource) {
        signature.setIndex = review.setIndex;
        signature.entryIndex = review.entryIndex;
    }

    signature.interpretationFingerprint =
        crypto.createHash('sha256')
            .update(JSON.stringify(
                review.proposedInterpretation || null
            ))
            .digest('hex');

    const persistentId = 'issue-' +
        crypto
            .createHash('sha256')
            .update(JSON.stringify(signature))
            .digest('hex')
            .slice(0, 32);

    return {
        persistentId,
        sourceMatchCount: matches.length,
        identificationMethod:
            !entryBound
                ? 'show-or-identity'
                : uniqueSource
                    ? 'unique-source'
                    : 'position-dependent',
        requiresReconciliation:
            entryBound && !uniqueSource
    };
}

module.exports = { identifyArchiveReview };
