const { identifyArchiveReview } =
    require('./identify-archive-review');

const validStatuses = new Set([
    'needs-review',
    'awaiting-source-update',
    'resolved',
    'deferred'
]);

function applyReviewDecisions(
    reviews,
    shows,
    storage = {
        schemaVersion: 1,
        decisions: {},
        history: []
    }
) {

    if (
        storage.schemaVersion !== 1 ||
        !storage.decisions ||
        typeof storage.decisions !== 'object' ||
        Array.isArray(storage.decisions) ||
        !Array.isArray(storage.history)
    ) {
        throw new Error(
            'Invalid review decision storage'
        );
    }

    for (const [id, decision] of
        Object.entries(storage.decisions)) {

        if (
            !decision ||
            !validStatuses.has(decision.status)
        ) {
            throw new Error(
                'Invalid review status: ' + id
            );
        }
    }

    const activeIds = new Set();

    const identified = reviews.map(review => {

        const identification =
            identifyArchiveReview(review, shows);

        const id = identification.persistentId;

        if (activeIds.has(id)) {
            throw new Error(
                'Duplicate persistent review ID: ' + id
            );
        }

        activeIds.add(id);

        const decision =
            storage.decisions[id] || null;

        const canApply =
            decision &&
            !identification.requiresReconciliation &&
            review.category !== 'source-reconciliation';

        return {
            ...review,
            ...identification,
            status: canApply
                ? decision.status
                : 'needs-review',
            savedDecision: decision,
            decisionApplied: Boolean(canApply)
        };
    });

    const inactiveDecisions = [];

    for (const [id, decision] of
        Object.entries(storage.decisions)) {

        if (!activeIds.has(id)) {

            inactiveDecisions.push({
                persistentId: id,
                ...decision,
                lifecycleState: 'issue-no-longer-detected'
            });
        }
    }

    const byCategory = {};
    const byStatus = {};

    for (const review of identified) {

        byCategory[review.category] =
            (byCategory[review.category] || 0) + 1;

        byStatus[review.status] =
            (byStatus[review.status] || 0) + 1;
    }

    return {
        reviews: identified,
        summary: {
            total: identified.length,
            byCategory,
            byStatus
        },
        inactiveDecisions,
        history: JSON.parse(
            JSON.stringify(storage.history)
        )
    };
}

module.exports = { applyReviewDecisions };
