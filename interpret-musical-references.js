const { extractReferenceCandidates } =
    require('./parse-musical-references');

const { splitReferenceTitles } =
    require('./split-reference-titles');

const vocabulary =
    require('./database/reference-vocabulary.json');

function interpretReferences(info = '') {

    const extracted = extractReferenceCandidates(info);
    const references = [];
    const reviewReasons = [];

    for (const candidate of extracted.candidates) {

        const text = candidate.text;

        if (
            /^"Hey Kevin" in the jam break\b/i.test(text) ||
            /^no WakaWOW jam and no third verse$/i.test(text)
        ) {
            continue;
        }

        if (
            /^(?:intro only|no intro|no ending jam)$/i.test(text) ||
            /^(?:John left stage|John switching|John & Rob leaving|Nick switching|members of Jellyband)/i.test(text) ||
            /^(?:DRUMLINZ jam|Vocal Jam|throat-singing intro)/i.test(text)
        ) {
            continue;
        }

        if (/^Sugar Magnolia jam ending$/i.test(text)) {
            reviewReasons.push({
                reason: 'ambiguous-reference-type',
                text
            });
            continue;
        }

        let working = text
            .replace(/^contained multiple teases of songs played over the weekend,\s*plus\s+(.+)$/i, '$1 teases')
            .replace(/,\s*Beau Speech & Midnight Countdown\s*(?:\(\s*\))?\s*$/i, '')
            .replace(/\bfastest First Tube ever\b/gi, 'First Tube')
            .replace(/^Toddapalooza plug,\s*/i, '')
            .replace(/^New Year Countdown\s*&\s*/i, '')
            .replace(/\s*\(at ludicrous speed\)/gi, '')
            .replace(/\bincluding\s+(?=Lola quotes?\b)/gi, '')
            .replace(/^(?:Debut Original|Debut Cover|Debut)\s+w\/\s*/i, '')
            .replace(/"\s*(quotes?)\s*"/gi, '$1')
            .replace(/\s+(?:sang|sung)\s+as\s+["“][^"”]*["”]\s*$/i, '')
            .replace(/\s+with\s+"Batman"\s+being\s+changed\s+to\s+"Chewy"\s*$/i, '')
            .replace(/\.\s*"Freeze!"\s*$/i, '')
            .replace(/\.\s*Storytime with Rob.*$/i, '')
            .replace(/\s+by\s+(?:John|Rob|Nick|Ben|Kevin)\s*[()]+\s*$/i, '')
            .replace(/\bMountain Jam\b(?=\s+(?:dance\s+)?(?:jams?|teases?|intro|fakeout)|\s*,|\s+&)/gi,
                'MountainZZJam')
            .replace(/\b(?:fakeout intro(?:\/verse)?|intro fakeout|fakeout into)\b/gi,
                'fakeout')
            .replace(/\bending quotes\b/gi, 'quotes')
            .replace(/\b(MountainZZJam)\s+dance\s+(?=jams?\b)/gi, '$1 ')
            .replace(/\b(?:full band|outro)\s+(?=jams?|teases?)/gi, '')
            .replace(/\b(?:by|bu)\s+(?:John|Rob|Nick|Ben|Kevin)(?:\s+&\s+(?:John|Rob|Nick|Ben|Kevin))*/gi, '')
            .replace(/\(\s*\)/g, '')
            .trim();

        const pattern =
            /\b(jams?|teases?|quotes?|excerpts?|fakeouts?|intros?|endings?)\b/gi;

        const markers = [...working.matchAll(pattern)];

        let previousEnd = 0;
        let activeTitles = [];

        for (const marker of markers) {

            let titleText = working
                .slice(previousEnd, marker.index)
                .replace(/^[\s,\/&]+/, '')
                .replace(/^and\s+/i, '')
                .replace(/^(?:multiple|alternate|latin)\s+/i, '')
                .trim()
                .replace(/\s+(?:latin|outro)$/i, '')
                .replace(/MountainZZJam/g, 'Mountain Jam')
                .trim();

            previousEnd =
                marker.index + marker[0].length;

            if (titleText) {

                const knownTitle = vocabulary.titles.some(
                    title => title.toLowerCase() ===
                        titleText.toLowerCase()
                );

                if (
                    /^no\s+/i.test(titleText) &&
                    !knownTitle &&
                    !/^No Man In No Man's Land$/i.test(titleText)
                ) {
                    activeTitles = [];
                    continue;
                }

                activeTitles =
                    splitReferenceTitles(titleText);
            }

            if (!activeTitles.length) continue;

            const type = marker[0]
                .toLowerCase()
                .replace(/s$/, '')
                .replace(/^intro$/, 'fakeout');

            for (const title of activeTitles) {

                const duplicate = references.some(
                    ref =>
                        ref.title.toLowerCase() ===
                            title.toLowerCase() &&
                        ref.type === type &&
                        ref.sourceClause === text
                );

                if (!duplicate) {
                    references.push({
                        title,
                        type,
                        sourceClause: text,
                        notes: extractReferenceNotes({
                            title,
                            type,
                            sourceClause: text
                        })
                    });
                }
            }
        }

        const suffix = working
            .slice(previousEnd)
            .trim();

        if (
            suffix &&
            !/^(?:for\s+|at\s+|because\s+|[()\s]+$)/i.test(suffix)
        ) {
            reviewReasons.push({
                reason: 'unrecognized-reference-suffix',
                text
            });
        }
    }

    return {
        sourceInfo: info,
        references,
        reviewReasons
    };
}



function extractReferenceNotes(ref) {

    const clause = ref.sourceClause || '';
    const notes = [];

    if (
        ref.title.toLowerCase() === 'first tube' &&
        ref.type === 'jam' &&
        /\bfastest First Tube ever jam\b/i.test(clause)
    ) {
        notes.push('Fastest ever');
    }

    if (
        ref.title.toLowerCase() === 'wipe out' &&
        ref.type === 'jam' &&
        /\bWipe Out jam\s*\(at ludicrous speed\)/i.test(clause)
    ) {
        notes.push('At ludicrous speed');
    }

    if (
        ref.title.toLowerCase() === 'lola' &&
        ref.type === 'quote' &&
        /Runnin' Down a Dream ending including Lola quotes?/i.test(clause)
    ) {
        notes.push("Within Runnin' Down a Dream ending");
    }

    const escapedTitle = ref.title.replace(
        /[.*+?^\x24{}()|[\]\\]/g,
        '\\module.exports = { interpretReferences };'
    );

    const typePatterns = {
        jam: 'jams?',
        tease: 'teases?',
        quote: 'quotes?',
        excerpt: 'excerpts?',
        fakeout: '(?:fakeouts?|intros?)',
        ending: 'endings?'
    };

    const typePattern =
        typePatterns[ref.type] || ref.type;

    const pattern = new RegExp(
        escapedTitle +
        '\\s+' +
        '(?:(latin|outro|dance|full band)\\s+)?' +
        '"?' + typePattern + '\\b"?' +
        '(?:\\s+(?:by|bu)\\s+' +
        '((?:John|Rob|Nick|Ben|Kevin)' +
        '(?:\\s+&\\s+(?:John|Rob|Nick|Ben|Kevin))*))?',
        'i'
    );

    const match = clause.match(pattern);

    if (match) {

        if (match[1]) {
            notes.push(
                match[1][0].toUpperCase() +
                match[1].slice(1)
            );
        }

        if (match[2]) {
            notes.push('By ' + match[2]);
        }

        const tail = clause.slice(
            match.index + match[0].length
        ).trim();

        const sungAs = tail.match(
            /^(?:sang|sung)\s+as\s+["“][^"”]*["”]/i
        );

        if (sungAs) {
            notes.push(
                sungAs[0][0].toUpperCase() +
                sungAs[0].slice(1)
            );
        }

        const changedLyrics = tail.match(
            /^with\s+["“][^"”]*["”]\s+being\s+changed\s+to\s+["“][^"”]*["”]/i
        );

        if (changedLyrics) {
            notes.push(
                changedLyrics[0][0].toUpperCase() +
                changedLyrics[0].slice(1)
            );
        }

        const quotedDetail = tail.match(
            /^\.\s*(["“][^"”]*["”])/
        );

        if (quotedDetail) {
            notes.push(quotedDetail[1]);
        }
    }

    return [...new Set(notes)].join('; ');
}


module.exports = { interpretReferences };
