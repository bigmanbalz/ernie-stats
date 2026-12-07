function classifyShowCompleteness(show, config = {}) {

    const sets = show.sets?.set || [];

    const entryCount = sets.reduce(
        (total, set) =>
            total + (set.song || []).length,
        0
    );

    const override =
        config.showStatuses?.[show.id];

    const reviewReasons = [];

    let status =
        entryCount > 0
            ? 'complete'
            : 'missing';

    let statusSource = 'inferred';

    let openerConfirmed =
        status === 'complete';

    let closerConfirmed =
        status === 'complete';

    if (override) {

        const requestedStatus =
            typeof override === 'string'
                ? override
                : override.status;

        if (
            !['complete', 'partial', 'missing']
                .includes(requestedStatus)
        ) {
            throw new Error(
                'Invalid show status: ' + show.id
            );
        }

        status = requestedStatus;
        statusSource = 'override';

        openerConfirmed =
            status === 'complete' ||
            (
                status === 'partial' &&
                override.openerConfirmed === true
            );

        closerConfirmed =
            status === 'complete' ||
            (
                status === 'partial' &&
                override.closerConfirmed === true
            );
    }

    if (entryCount === 0 && status !== 'missing') {

        reviewReasons.push(
            'setlist-status-conflicts-with-source'
        );

        status = 'missing';
    }

    if (entryCount > 0 && status === 'missing') {

        reviewReasons.push(
            'setlist-status-conflicts-with-source'
        );

        status = 'partial';
    }

    if (status === 'missing') {

        openerConfirmed = false;
        closerConfirmed = false;

        reviewReasons.push('missing-setlist');
    }

    if (status === 'partial') {

        reviewReasons.push('partial-setlist');
    }

    if (reviewReasons.includes(
        'setlist-status-conflicts-with-source'
    )) {
        openerConfirmed = false;
        closerConfirmed = false;
    }

    const labels = {
        complete: 'Complete',
        partial: 'Partial',
        missing: 'Not Yet Available'
    };

    return {
        showId: show.id,
        status,
        statusLabel: labels[status],
        statusSource,
        entryCount,
        openerConfirmed,
        closerConfirmed,
        eligibility: {
            showCount: true,
            touringHistory: true,
            songGaps: true,
            knownPerformances: entryCount > 0,
            lengthStatistics: status === 'complete',
            openerStatistics: openerConfirmed,
            closerStatistics: closerConfirmed
        },
        reviewReasons
    };
}

module.exports = { classifyShowCompleteness };
