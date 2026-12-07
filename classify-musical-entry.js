function classifyEntry(song, config = {}) {

    const title = song.name.trim();
    const info = song.info || '';
    const coverArtist = song.cover?.name || null;

    const result = {
        sourceTitle: song.name,
        title,
        category: null,
        subtype: null,
        parentTitle: null,
        coverArtist,
        guestArtist: song.with?.name || null,
        sourceInfo: info,
        tape: song.tape === true,
        unfinished: /\bunfinished\b/i.test(info),
        reviewReasons: []
    };

    function finish(category, subtype = null, parentTitle = null) {
        result.category = category;
        result.subtype = subtype;
        result.parentTitle = parentTitle;
        return result;
    }

    // Taped music is not a live performance.
    if (result.tape) {

        if (/\b(jam|jammed|played along|joined)\b/i.test(info)) {
            result.reviewReasons.push('tape-with-live-participation');
        }

        return finish('other', 'tape');
    }

    // Explicitly confirmed title classifications.
    const known = config.entryClassifications || {};

    if (Object.prototype.hasOwnProperty.call(known, title)) {
        const entry = known[title];

        return finish(
            entry.category,
            entry.subtype || null,
            entry.parentTitle || null
        );
    }

    // Reprises are independent songs.
    if (/\breprise\b/i.test(title)) {
        return finish(coverArtist ? 'cover' : 'original');
    }

    // Standalone musical references.
    const reference = title.match(
        /^(.+?)\s+(teases?|quotes?|excerpts?|fakeouts?|endings?|intro)$/i
    );

    if (reference) {

        const types = {
            tease: 'tease',
            teases: 'tease',
            quote: 'quote',
            quotes: 'quote',
            excerpt: 'excerpt',
            excerpts: 'excerpt',
            fakeout: 'fakeout',
            fakeouts: 'fakeout',
            ending: 'ending',
            endings: 'ending',
            intro: 'fakeout'
        };

        return finish(
            'tease',
            types[reference[2].toLowerCase()],
            reference[1].trim()
        );
    }

    // Lowercase "jam" suffix follows the band's
    // established named-jam convention.
    const namedJam = title.match(/^(.+?)\s+jam$/);

    if (namedJam) {
        return finish(
            'jam',
            'named',
            namedJam[1].trim()
        );
    }

    // Unconfirmed titles containing Jam require review.
    if (/\bjam\b/i.test(title)) {
        result.reviewReasons.push('ambiguous-jam-title');
        return finish('unresolved');
    }

    // Potential non-musical entries.
    if (/\b(announcement|announcment|banter)\b/i.test(title)) {
        result.reviewReasons.push('possible-non-musical-entry');
        return finish('unresolved');
    }

    // Standard live song performance.
    return finish(coverArtist ? 'cover' : 'original');
}

module.exports = { classifyEntry };
