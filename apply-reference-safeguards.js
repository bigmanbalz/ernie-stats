const { interpretReferences } =
    require('./interpret-musical-references');

const { normalizeTitle } =
    require('./resolve-song-identity');

const historical =
    require('./database/reference-review-bindings.json');

function applyReferenceSafeguards(
    context,
    activeBindings = historical.bindings
) {

    const interpreted =
        interpretReferences(context.sourceInfo || '');

    const bindings = activeBindings.filter(
        binding =>
            binding.showId === context.showId &&
            binding.setIndex === context.setIndex &&
            binding.entryIndex === context.entryIndex &&
            binding.sourceTitle === context.sourceTitle &&
            binding.sourceInfo === context.sourceInfo
    );

    const reviews = [...interpreted.reviewReasons];

    const references = [];
    const withheldReferences = [];

    for (const ref of interpreted.references) {

        const blocked = bindings.some(
            binding =>
                binding.blockTitles.some(
                    title =>
                        normalizeTitle(title) ===
                        normalizeTitle(ref.title)
                )
        );

        const explicitlyRetained = bindings.some(
            binding =>
                binding.retain.some(
                    retained =>
                        normalizeTitle(retained.title) ===
                        normalizeTitle(ref.title) &&
                        retained.type === ref.type
                )
        );

        const flaggedClause =
            interpreted.reviewReasons.some(
                review =>
                    review.text === ref.sourceClause
            );

        if (
            blocked ||
            (flaggedClause && !explicitlyRetained)
        ) {

            withheldReferences.push({
                ...ref,
                reason: blocked
                    ? 'historical-review'
                    : 'flagged-source-clause'
            });

        } else {

            references.push(ref);
        }
    }

    for (const binding of bindings) {

        reviews.push({
            reason: binding.reason,
            text: binding.sourceInfo,
            seedId: binding.seedId
        });
    }

    return {
        sourceInfo: interpreted.sourceInfo,
        references,
        withheldReferences,
        reviewReasons: reviews,
        appliedBindings:
            bindings.map(binding => binding.seedId)
    };
}

module.exports = { applyReferenceSafeguards };
