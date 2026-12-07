function validateSongBankSettings(settings) {
    if (!settings || settings.schemaVersion !== 1) {
        throw new Error('Invalid Song Bank settings schema.');
    }

    const fields = {
        overall: [
            'recentExclusion',
            'rotationWindow',
            'fallingOutMinimum',
            'longLostMinimum',
            'overdueMinimum',
            'forgottenMinimum'
        ],
        location: [
            'recentExclusion',
            'rotationWindow',
            'fallingOutMinimum',
            'neverPlayedMinimum',
            'overdueMinimum',
            'freshMinimum',
            'fallingOutMinimumVisits'
        ],
        button: [
            'minimumPlays',
            'recentExclusion',
            'minimumPositionAppearances'
        ],
        onTheTable: [
            'minimumOccurrences',
            'recentExclusion',
            'minimumPositionAppearances'
        ],
        display: [
            'initialResultsPerCategory'
        ]
    };

    for (const [group, names] of Object.entries(fields)) {
        for (const field of names) {
            const value = settings[group]?.[field];

            if (!Number.isSafeInteger(value) || value < 1) {
                throw new Error(
                    'Invalid setting: ' + group + '.' + field
                );
            }
        }
    }

    for (const group of ['overall', 'location']) {
        const s = settings[group];

        if (s.recentExclusion >= s.rotationWindow) {
            throw new Error(
                group + ': exclusion must be smaller than rotation window.'
            );
        }

        if (
            s.fallingOutMinimum >
            s.rotationWindow - s.recentExclusion
        ) {
            throw new Error(
                group + ': Falling Out minimum exceeds available window.'
            );
        }
    }

    if (
        settings.overall.forgottenMinimum >=
        settings.overall.longLostMinimum
    ) {
        throw new Error(
            'Forgotten Gems minimum must be below Long Lost Regulars minimum.'
        );
    }

    if (settings.overall.overdueMinimum < 2) {
        throw new Error(
            'Overdue calculations require at least two historical plays.'
        );
    }

    if (settings.location.overdueMinimum < 2) {
        throw new Error(
            'Local overdue calculations require at least two local plays.'
        );
    }

    if (
        settings.location.freshMinimum >
        settings.overall.rotationWindow
    ) {
        throw new Error(
            'Fresh for Here minimum exceeds overall rotation window.'
        );
    }

    return true;
}

module.exports = { validateSongBankSettings };
