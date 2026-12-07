function buildIdentityRelationships(
    shows,
    identities,
    aliases = {}
) {

    const records = new Map();

    for (const identity of identities) {

        records.set(identity.identityKey, {
            ...identity,
            relationships: {
                parentIdentities: new Set(),
                standaloneJams: new Set(),
                standaloneTeases: new Set(),
                repriseIdentities: new Set(),
                repriseOf: new Set(),
                referencedWithin: new Set(),
                containsReferences: new Set()
            }
        });
    }

    function connect(from, type, to) {

        if (!from || !to) return;

        if (!records.has(from) || !records.has(to)) {
            throw new Error(
                'Missing relationship identity: ' +
                from + ' / ' + to
            );
        }

        records.get(from)
            .relationships[type].add(to);
    }

    for (const show of shows) {

        for (const set of show.sets) {

            for (const entry of set.entries) {

                const key = entry.identityKey;
                const parent = entry.parentIdentityKey;

                if (key && parent) {

                    connect(
                        key,
                        'parentIdentities',
                        parent
                    );

                    if (entry.category === 'jam') {

                        connect(
                            parent,
                            'standaloneJams',
                            key
                        );

                    } else if (
                        entry.category === 'tease'
                    ) {

                        connect(
                            parent,
                            'standaloneTeases',
                            key
                        );
                    }
                }

                for (const ref of entry.references) {

                    connect(
                        key,
                        'containsReferences',
                        ref.identityKey
                    );

                    connect(
                        ref.identityKey,
                        'referencedWithin',
                        key
                    );
                }
            }
        }
    }

    const { normalizeTitle } =
        require('./resolve-song-identity');

    for (const identity of identities) {

        const match = identity.title.match(
            /^(.+?)\s*(?:\((?:a brief\s+)?reprise\)|\s+reprise)$/i
        );

        if (!match) continue;

        const { resolveSongIdentity } =
            require('./resolve-song-identity');

        const parentKey = resolveSongIdentity(
            match[1].trim(),
            aliases
        ).identityKey;

        if (
            records.has(parentKey) &&
            parentKey !== identity.identityKey
        ) {

            connect(
                identity.identityKey,
                'repriseOf',
                parentKey
            );

            connect(
                parentKey,
                'repriseIdentities',
                identity.identityKey
            );
        }
    }

    return [...records.values()].map(record => ({

        ...record,

        relationships: Object.fromEntries(
            Object.entries(record.relationships)
                .map(([type, keys]) => [
                    type,
                    [...keys].sort()
                ])
        )
    }));
}

module.exports = {
    buildIdentityRelationships
};
