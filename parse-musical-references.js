const { parsePerformanceAttributes } =
    require('./parse-performance-attributes');

const referenceTypes = {
    jam: 'jam',
    jams: 'jam',
    tease: 'tease',
    teases: 'tease',
    quote: 'quote',
    quotes: 'quote',
    excerpt: 'excerpt',
    excerpts: 'excerpt',
    fakeout: 'fakeout',
    fakeouts: 'fakeout',
    intro: 'fakeout',
    intros: 'fakeout',
    ending: 'ending',
    endings: 'ending'
};

function extractReferenceCandidates(info = '') {

    const attributes = parsePerformanceAttributes(info);

    const candidates = [];

    const clauses = attributes.notes
        .replace(/\b(?:Debut Cover|Debut)\s+w\//gi, 'w/')
        .split(';');

    for (const clause of clauses) {

        const text = clause
            .trim()
            .replace(/^\[\d+\]\s*/, '')
            .replace(/^w\/\s*/i, '');

        if (!text) continue;

        const pattern =
            /\b(?:jams?|teases?|quotes?|excerpts?|fakeouts?|intros?|endings?)\b/gi;

        const markers = [...text.matchAll(pattern)];

        if (!markers.length) continue;

        candidates.push({
            text,
            markers: markers.map(marker => ({
                source: marker[0],
                type: referenceTypes[marker[0].toLowerCase()],
                position: marker.index
            }))
        });
    }

    return {
        sourceInfo: info,
        notes: attributes.notes,
        candidates
    };
}

module.exports = {
    extractReferenceCandidates,
    referenceTypes
};
