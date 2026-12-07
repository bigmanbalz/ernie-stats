const {
    resolveSongIdentity
} = require('./resolve-song-identity');

function createIdentityRegistry(aliases = {}) {

    const identities = new Map();

    function register(title, options = {}) {

        const resolved =
            resolveSongIdentity(title, aliases);

        const key = resolved.identityKey;

        if (!key) {
            throw new Error('Empty song identity');
        }

        if (!identities.has(key)) {

            identities.set(key, {
                identityKey: key,
                title: resolved.canonicalTitle,
                titlePriority: 0,
                sourceTitles: new Set(),
                categories: new Set(),
                coverArtists: new Set(),
                occurrenceTypes: new Set()
            });
        }

        const identity = identities.get(key);

        identity.sourceTitles.add(
            resolved.sourceTitle
        );

        const priority =
            resolved.aliasApplied ? 3 :
            options.occurrenceType === 'full' ? 2 : 1;

        if (priority > identity.titlePriority) {

            identity.title =
                resolved.canonicalTitle;

            identity.titlePriority = priority;
        }

        if (options.category) {
            identity.categories.add(options.category);
        }

        if (options.coverArtist) {
            identity.coverArtists.add(options.coverArtist);
        }

        if (options.occurrenceType) {
            identity.occurrenceTypes.add(
                options.occurrenceType
            );
        }

        return key;
    }

    function getIdentities() {

        return [...identities.values()]
            .map(identity => ({
                identityKey: identity.identityKey,
                title: identity.title,
                sourceTitles:
                    [...identity.sourceTitles].sort(),
                categories:
                    [...identity.categories].sort(),
                coverArtists:
                    [...identity.coverArtists].sort(),
                occurrenceTypes:
                    [...identity.occurrenceTypes].sort(),
                hasFullPerformance:
                    identity.occurrenceTypes.has('full')
            }))
            .sort((a, b) =>
                a.identityKey.localeCompare(b.identityKey)
            );
    }

    return {
        register,
        getIdentities
    };
}

module.exports = { createIdentityRegistry };
