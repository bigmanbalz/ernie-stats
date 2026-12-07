const crypto = require('crypto');

function createReviewQueue() {

    const reviews = new Map();

    function addReview(details = {}) {

        if (!details.category || !details.reason) {
            throw new Error(
                'Review category and reason are required'
            );
        }

        const location = {
            showId: details.showId || null,
            setIndex: details.setIndex ?? null,
            entryIndex: details.entryIndex ?? null,
            identityKey: details.identityKey || null
        };

        const signature = JSON.stringify({
            category: details.category,
            reason: details.reason,
            location,
            sourceTitle: details.sourceTitle || '',
            sourceInfo: details.sourceInfo || '',
            referenceTitle: details.referenceTitle || '',
            referenceType: details.referenceType || '',
            sourceClause: details.sourceClause || ''
        });

        const reviewId = 'review-' +
            crypto
                .createHash('sha256')
                .update(signature)
                .digest('hex')
                .slice(0, 24);

        if (reviews.has(reviewId)) {
            return reviewId;
        }

        reviews.set(reviewId, {
            reviewId,
            category: details.category,
            reason: details.reason,
            status: 'needs-review',

            ...location,

            date: details.date || null,
            venue: details.venue || null,
            city: details.city || null,

            sourceTitle: details.sourceTitle || '',
            sourceInfo: details.sourceInfo || '',
            sourceUrl: details.sourceUrl || null,

            referenceTitle:
                details.referenceTitle || null,

            referenceType:
                details.referenceType || null,

            sourceClause:
                details.sourceClause || null,

            proposedInterpretation:
                details.proposedInterpretation || null,

            resolutionOptions:
                details.resolutionOptions || [
                    'correct-source',
                    'resolve-in-archive',
                    'accept-as-written',
                    'defer'
                ]
        });

        return reviewId;
    }

    function getReviews() {

        return [...reviews.values()]
            .sort((a, b) =>
                a.category.localeCompare(b.category) ||
                a.reviewId.localeCompare(b.reviewId)
            );
    }

    function getSummary() {

        const byCategory = {};
        const byStatus = {};

        for (const review of reviews.values()) {

            byCategory[review.category] =
                (byCategory[review.category] || 0) + 1;

            byStatus[review.status] =
                (byStatus[review.status] || 0) + 1;
        }

        return {
            total: reviews.size,
            byCategory,
            byStatus
        };
    }

    return {
        addReview,
        getReviews,
        getSummary
    };
}

module.exports = { createReviewQueue };
