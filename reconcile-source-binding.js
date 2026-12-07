function reconcileSourceBinding(binding, shows) {

    const show = shows.find(
        show => show.id === binding.showId
    );

    if (!show) {
        return {
            status: 'show-missing',
            binding,
            candidates: []
        };
    }

    const entries = [];

    for (const [setIndex, set] of
        (show.sets?.set || []).entries()) {

        for (const [entryIndex, song] of
            (set.song || []).entries()) {

            entries.push({
                showId: show.id,
                setIndex,
                entryIndex,
                sourceTitle: song.name,
                sourceInfo: song.info || ''
            });
        }
    }

    const exactMatches = entries.filter(
        entry =>
            entry.sourceTitle === binding.sourceTitle &&
            entry.sourceInfo === binding.sourceInfo
    );

    const samePosition = exactMatches.find(
        entry =>
            entry.setIndex === binding.setIndex &&
            entry.entryIndex === binding.entryIndex
    );

    if (samePosition && exactMatches.length === 1) {

        return {
            status: 'unchanged',
            binding,
            candidates: [samePosition]
        };
    }

    if (exactMatches.length === 1) {

        return {
            status: 'relocated',
            binding: {
                ...binding,
                ...exactMatches[0]
            },
            candidates: exactMatches
        };
    }

    if (exactMatches.length > 1) {

        return {
            status: 'ambiguous-match',
            binding,
            candidates: exactMatches
        };
    }

    const titleMatches = entries.filter(
        entry =>
            entry.sourceTitle === binding.sourceTitle
    );

    return {
        status: titleMatches.length
            ? 'source-changed'
            : 'entry-missing',
        binding,
        candidates: titleMatches
    };
}

module.exports = { reconcileSourceBinding };
