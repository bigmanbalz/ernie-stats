function classifyCompletedGap(gap) {
    if (gap >= 100) return 'monster';
    if (gap >= 50) return 'bustout';
    return null;
}

function classifyCurrentGap(gap) {
    if (gap >= 100) return 'monster';
    if (gap >= 90) return 'monster-watch';
    if (gap >= 50) return 'bustout';
    if (gap >= 40) return 'bustout-watch';
    return null;
}

function buildGapStatistics(shows, performanceStatistics) {
    const histories = new Map();
    const completedGaps = [];
    const bustouts = [];
    const songs = [];
    const performanceGaps = [];

    const showPositions = new Map(
        shows.map((show, index) => [show.showId, index])
    );

    for (const performance of performanceStatistics.performances) {
        if (!showPositions.has(performance.showId)) {
            throw new Error(
                'Unknown performance show: ' + performance.showId
            );
        }

        if (!histories.has(performance.identityKey)) {
            histories.set(performance.identityKey, []);
        }

        histories.get(performance.identityKey).push(performance);
    }

    for (const [identityKey, history] of histories) {
        history.sort((a, b) =>
            showPositions.get(a.showId) -
            showPositions.get(b.showId)
        );

        const gaps = [];

        for (let i = 0; i < history.length; i++) {
            const current = history[i];
            const previous = history[i - 1] || null;

            const gap = previous
                ? showPositions.get(current.showId) -
                  showPositions.get(previous.showId) - 1
                : null;

            if (gap !== null && gap < 0) {
                throw new Error(
                    'Invalid gap for ' + identityKey
                );
            }

            const status = gap === null
                ? null
                : classifyCompletedGap(gap);

            const record = {
                identityKey,
                title: current.title,
                performanceId: current.performanceId,
                showId: current.showId,
                eventDate: current.eventDate,
                chronologicalDate: current.chronologicalDate,
                venue: current.venue,
                playNumber: i + 1,
                previousPlays: i,
                debut: i === 0,
                gap,
                status,
                previousPerformanceId:
                    previous?.performanceId || null,
                previousShowId:
                    previous?.showId || null,
                previousDate:
                    previous?.eventDate || null,
                previousVenue:
                    previous?.venue || null
            };

            performanceGaps.push(record);

            if (gap !== null) {
                gaps.push(gap);
                completedGaps.push(record);
            }

            if (status) bustouts.push(record);
        }

        const first = history[0];
        const last = history[history.length - 1];

        const currentGap = shows.length - 1 -
            showPositions.get(last.showId);

        const averageGapExact = gaps.length
            ? gaps.reduce((n, gap) => n + gap, 0) /
                gaps.length
            : null;

        const averageGap = averageGapExact === null
            ? null
            : Math.round(averageGapExact * 10) / 10;

        songs.push({
            identityKey,
            title: first.title,
            playCount: history.reduce(
                (n, p) => n + p.playCount, 0
            ),
            currentGap,
            currentGapStatus: classifyCurrentGap(currentGap),
            previousGap: gaps.length
                ? gaps[gaps.length - 1]
                : null,
            averageGap,
            averageGapExact,
            longestGap: gaps.length
                ? Math.max(...gaps)
                : null,
            firstShowId: first.showId,
            firstDate: first.eventDate,
            firstVenue: first.venue,
            lastShowId: last.showId,
            lastDate: last.eventDate,
            lastVenue: last.venue,
            completedGapCount: gaps.length
        });
    }

    songs.sort((a, b) =>
        a.identityKey.localeCompare(b.identityKey)
    );

    const chronologicalSort = (a, b) =>
        showPositions.get(a.showId) -
        showPositions.get(b.showId) ||
        a.identityKey.localeCompare(b.identityKey);

    completedGaps.sort(chronologicalSort);
    performanceGaps.sort(chronologicalSort);
    bustouts.sort(chronologicalSort);

    return {
        schemaVersion: 1,
        songs,
        performanceGaps,
        completedGaps,
        bustouts,
        summary: {
            songs: songs.length,
            completedGaps: completedGaps.length,
            totalBustouts: bustouts.length,
            standardBustouts: bustouts.filter(
                b => b.status === 'bustout'
            ).length,
            monsterGaps: bustouts.filter(
                b => b.status === 'monster'
            ).length,
            bustoutWatch: songs.filter(
                s => s.currentGapStatus === 'bustout-watch'
            ).length,
            monsterWatch: songs.filter(
                s => s.currentGapStatus === 'monster-watch'
            ).length,
            currentlyBustoutEligible: songs.filter(
                s => s.currentGap >= 50
            ).length,
            currentlyMonsterEligible: songs.filter(
                s => s.currentGap >= 100
            ).length
        }
    };
}

module.exports = {
    classifyCompletedGap,
    classifyCurrentGap,
    buildGapStatistics
};
