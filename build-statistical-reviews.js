const { applyReviewDecisions } =
    require('./apply-review-decisions');

function buildStatisticalReviews(
    musicalQueue,
    performanceStatistics,
    sourceShows,
    decisionStorage
) {
    const combinedReviews = [
        ...musicalQueue.reviews,
        ...performanceStatistics.reviews
    ];

    const lifecycle = applyReviewDecisions(
        combinedReviews,
        sourceShows,
        decisionStorage
    );

    return {
        schemaVersion: 1,
        ...lifecycle,
        reconciliation: musicalQueue.reconciliation,
        reconciliationHistory:
            musicalQueue.reconciliationHistory,
        publicationBlocked:
            musicalQueue.publicationBlocked
    };
}

module.exports = { buildStatisticalReviews };
