const {
    normalizeTitle,
    resolveSongIdentity
} = require('./resolve-song-identity');

function validateAliases(aliases = {}) {

    const errors = [];
    const normalized = new Map();

    if (
        !aliases ||
        typeof aliases !== 'object' ||
        Array.isArray(aliases)
    ) {
        return {
            valid: false,
            errors: ['Invalid alias configuration']
        };
    }

    for (const [alias, target] of Object.entries(aliases)) {

        const key = normalizeTitle(alias);

        if (!key) {
            errors.push('Empty alias title');
            continue;
        }

        if (
            typeof target !== 'string' ||
            !normalizeTitle(target)
        ) {
            errors.push('Invalid target: ' + alias);
            continue;
        }

        if (
            normalized.has(key) &&
            normalizeTitle(normalized.get(key)) !==
                normalizeTitle(target)
        ) {
            errors.push('Conflicting alias: ' + alias);
        }

        normalized.set(key, target);

        const isReprise = title =>
            /\breprise\b/i.test(title);

        if (isReprise(alias) !== isReprise(target)) {
            errors.push(
                'Reprise identity conflict: ' +
                alias + ' => ' + target
            );
        }

        const genericJams = [
            'jam',
            'another jam',
            'yet another jam'
        ];

        const targetKey = normalizeTitle(target);

        if (
            key !== targetKey &&
            (
                genericJams.includes(key) ||
                genericJams.includes(targetKey)
            )
        ) {
            errors.push(
                'Generic jam identity conflict: ' +
                alias + ' => ' + target
            );
        }
    }

    if (!errors.length) {

        for (const alias of Object.keys(aliases)) {

            try {
                resolveSongIdentity(alias, aliases);
            } catch (error) {
                errors.push(error.message);
            }
        }
    }

    return {
        valid: errors.length === 0,
        errors: [...new Set(errors)]
    };
}

module.exports = { validateAliases };
