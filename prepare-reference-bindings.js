const { reconcileSourceBinding } =
    require('./reconcile-source-binding');

const historical =
    require('./database/reference-review-bindings.json');

function prepareReferenceBindings(
    shows,
    bindings = historical.bindings
) {

    const activeBindings = [];
    const unresolvedBindings = [];
    const reconciliationHistory = [];

    const summary = {
        total: bindings.length,
        unchanged: 0,
        relocated: 0,
        unresolved: 0
    };

    for (const binding of bindings) {

        const result =
            reconcileSourceBinding(binding, shows);

        if (
            result.status === 'unchanged' ||
            result.status === 'relocated'
        ) {

            activeBindings.push(result.binding);
            summary[result.status]++;

        } else {

            unresolvedBindings.push(result);
            summary.unresolved++;
        }

        if (result.status !== 'unchanged') {

            reconciliationHistory.push({
                seedId: binding.seedId,
                status: result.status,
                originalBinding: binding,
                currentBinding: result.binding,
                candidates: result.candidates
            });
        }
    }

    return {
        activeBindings,
        unresolvedBindings,
        reconciliationHistory,
        summary
    };
}

module.exports = { prepareReferenceBindings };
