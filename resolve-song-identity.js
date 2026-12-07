function normalizeTitle(title = '') {

    return String(title)
        .normalize('NFC')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function resolveSongIdentity(title, aliases = {}) {

    const sourceTitle = String(title || '').trim();

    let canonicalTitle = sourceTitle;
    let identityKey = normalizeTitle(sourceTitle);

    const visited = new Set();
    const aliasIndex = new Map();

    for (const [alias, target] of Object.entries(aliases)) {

        const key = normalizeTitle(alias);

        if (
            aliasIndex.has(key) &&
            aliasIndex.get(key) !== target
        ) {
            throw new Error(
                'Conflicting alias: ' + alias
            );
        }

        aliasIndex.set(key, target);
    }

    let aliasApplied = false;

    while (aliasIndex.has(identityKey)) {

        if (visited.has(identityKey)) {
            throw new Error(
                'Circular alias: ' + sourceTitle
            );
        }

        visited.add(identityKey);

        const target = aliasIndex.get(identityKey);

        if (typeof target !== 'string' || !target.trim()) {
            throw new Error(
                'Invalid alias target: ' + sourceTitle
            );
        }

        canonicalTitle = target.trim();
        aliasApplied = true;

        const nextKey = normalizeTitle(canonicalTitle);

        if (nextKey === identityKey) break;

        identityKey = nextKey;
    }

    return {
        sourceTitle,
        canonicalTitle,
        identityKey,
        aliasApplied
    };
}

module.exports = {
    normalizeTitle,
    resolveSongIdentity
};
