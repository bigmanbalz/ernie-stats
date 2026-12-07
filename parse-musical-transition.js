function parseTransition(info = '') {

    const markers = info.match(
        /\[(?:->|>)\]|->|>/g
    ) || [];

    const types = markers.map(marker =>
        marker.includes('->')
            ? 'jammed-through'
            : 'stop-start'
    );

    const uniqueTypes = [...new Set(types)];

    const result = {
        transition: 'none',
        markers,
        displayInfo: info
            .replace(/\[(?:->|>)\]|->|>/g, '')
            .trim(),
        reviewReasons: []
    };

    if (uniqueTypes.length > 1) {

        result.transition = 'unresolved';

        result.reviewReasons.push(
            'conflicting-transition-markers'
        );

    } else if (uniqueTypes.length === 1) {

        result.transition = uniqueTypes[0];

        if (markers.length > 1) {
            result.reviewReasons.push(
                'multiple-transition-markers'
            );
        }
    }

    return result;
}

module.exports = { parseTransition };
