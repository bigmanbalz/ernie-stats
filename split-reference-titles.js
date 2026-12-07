const vocabulary =
    require('./database/reference-vocabulary.json');

function splitReferenceTitles(text, titles = vocabulary.titles) {

    const protectedTitles = titles
        .filter(title => /&|\band\b|,|\//i.test(title))
        .sort((a, b) => b.length - a.length);

    const replacements = [];

    let working = text;

    for (const title of protectedTitles) {

        const escaped = title.replace(
            /[.*+?^$(){}|[\]\\]/g,
            '\\$&'
        );

        const pattern = new RegExp(
            '(?<![\\w])' + escaped + '(?![\\w])',
            'gi'
        );

        working = working.replace(pattern, match => {

            const token = 'ZZTITLE' +
                replacements.length + 'ZZ';

            replacements.push(match);

            return token;
        });
    }

    return working
        .split(/\s*,\s*|\s+&\s+|\s+and\s+/i)
        .map(part => {

            let restored = part;

            replacements.forEach((title, index) => {

                restored = restored.replace(
                    'ZZTITLE' + index + 'ZZ',
                    () => title
                );
            });

            return restored.trim();
        })
        .filter(Boolean);
}

module.exports = { splitReferenceTitles };
