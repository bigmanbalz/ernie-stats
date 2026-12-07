/**
 * Public Archive data boundary.
 *
 * Statistical engines retain internal diagnostic
 * information for validation and Archive Manager.
 *
 * Public projection removes administrative fields
 * without changing musical or statistical results.
 */

const INTERNAL_FIELDS = Object.freeze([
    'privateBuildId',
    'bandTools',
    'songBankSettings',
    'overallRotation',
    'locationRotation',
    'onTheTable',
    'reviewQueue',
    'reviewDecisions',
    'reconciliationHistory',
    'inactiveDecisions',
    'publicationBlocked',
    'manager',
    'settings',
    'reviews',
    'decisions',
    'sourceEntry',
    'withheldReferences',
    'reviewReasons',
    'needsReview',
    'reviewCount'
]);

const internalFields =
    new Set(INTERNAL_FIELDS);

/**
 * Return a public-safe copy without modifying
 * the original statistical records.
 */

function projectPublicData(value) {

    if (Array.isArray(value)) {
        return value.map(projectPublicData);
    }

    if (
        value === null ||
        typeof value !== 'object'
    ) {
        return value;
    }

    return Object.fromEntries(
        Object.entries(value)
            .filter(([key]) =>
                !internalFields.has(key)
            )
            .map(([key, child]) => [
                key,
                projectPublicData(child)
            ])
    );
}

/**
 * Reject prohibited administrative fields
 * anywhere inside a public collection.
 */

function validatePublicData(
    value,
    location = 'public'
) {

    if (
        value === null ||
        typeof value !== 'object'
    ) {
        return;
    }

    if (Array.isArray(value)) {
        value.forEach((child, index) =>
            validatePublicData(
                child,
                location + '[' + index + ']'
            )
        );

        return;
    }

    for (const [key, child] of
        Object.entries(value)
    ) {
        const field =
            location + '.' + key;

        if (internalFields.has(key)) {
            throw new Error(
                'Internal field in public data: ' +
                field
            );
        }

        validatePublicData(child, field);
    }
}

module.exports = {
    INTERNAL_FIELDS,
    projectPublicData,
    validatePublicData
};
