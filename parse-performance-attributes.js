const { parseTransition } =
    require('./parse-musical-transition');

function parsePerformanceAttributes(info = '') {

    const transition = parseTransition(info);

    const unfinishedPattern =
        /\bunfinished\b|\bunf\./i;

    const incompletePattern =
        /\bincomplete\b|\binc\./i;

    return {
        sourceInfo: info,

        notes: transition.displayInfo,

        unfinished: unfinishedPattern.test(info),

        incomplete: incompletePattern.test(info),

        transition: transition.transition,

        transitionMarkers: transition.markers,

        reviewReasons: [...transition.reviewReasons]
    };
}

module.exports = { parsePerformanceAttributes };
