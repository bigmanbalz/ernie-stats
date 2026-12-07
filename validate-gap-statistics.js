const assert = require('assert');

const {
    classifyCompletedGap,
    classifyCurrentGap,
    buildGapStatistics
} = require('./build-gap-statistics');

const { buildPerformanceStatistics } =
    require('./build-performance-statistics');

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        passed++;
        console.log('PASS | ' + name);
    } catch (error) {
        failed++;
        console.log('FAIL | ' + name);
        console.log(error.message);
    }
}

function fixture(totalShows, playPositions) {
    const shows = Array.from(
        { length: totalShows },
        (_, i) => ({
            showId: 'show-' + i,
            showIndex: i,
            completeness: {
                status: playPositions.includes(i)
                    ? 'complete' : 'missing'
            }
        })
    );

    const performances = playPositions.map(i => ({
        performanceId: 'performance-' + i,
        identityKey: 'a',
        title: 'A',
        showId: 'show-' + i,
        showIndex: i,
        playCount: 1
    }));

    return buildGapStatistics(shows, { performances });
}

console.log('\n=== GAP THRESHOLDS ===');

for (const [gap, expected] of [
    [0, null],
    [49, null],
    [50, 'bustout'],
    [99, 'bustout'],
    [100, 'monster'],
    [150, 'monster']
]) {
    test('Completed gap of ' + gap, () => {
        assert.strictEqual(
            classifyCompletedGap(gap), expected
        );
    });
}

for (const [gap, expected] of [
    [39, null],
    [40, 'bustout-watch'],
    [49, 'bustout-watch'],
    [50, 'bustout'],
    [89, 'bustout'],
    [90, 'monster-watch'],
    [99, 'monster-watch'],
    [100, 'monster']
]) {
    test('Current gap of ' + gap, () => {
        assert.strictEqual(
            classifyCurrentGap(gap), expected
        );
    });
}

console.log('\n=== GAP CALCULATIONS ===');

test('Latest show produces current gap zero', () => {
    assert.strictEqual(
        fixture(10, [9]).songs[0].currentGap, 0
    );
});

test('Consecutive shows produce completed gap zero', () => {
    assert.strictEqual(
        fixture(10, [3, 4]).songs[0].previousGap, 0
    );
});

test('Single performance has no completed gaps', () => {
    const song = fixture(10, [3]).songs[0];

    assert.strictEqual(song.previousGap, null);
    assert.strictEqual(song.averageGap, null);
    assert.strictEqual(song.longestGap, null);
});

test('Missing setlists count toward gaps', () => {
    assert.strictEqual(
        fixture(52, [0, 51]).songs[0].previousGap, 50
    );
});

test('Average and longest gaps calculated correctly', () => {
    const song = fixture(20, [0, 4, 10]).songs[0];

    assert.strictEqual(song.previousGap, 5);
    assert.strictEqual(song.averageGap, 4);
    assert.strictEqual(song.longestGap, 5);
    assert.strictEqual(song.currentGap, 9);
});

test('Average gap rounded to one decimal', () => {
    assert.strictEqual(
        fixture(20, [0, 2, 5, 9])
            .songs[0].averageGap,
        2
    );

    assert.strictEqual(
        fixture(20, [0, 2, 5, 10])
            .songs[0].averageGap,
        2.3
    );
});

test('Debut is not a bustout', () => {
    const result = fixture(150, [149]);

    assert.strictEqual(result.bustouts.length, 0);
    assert.strictEqual(
        result.performanceGaps[0].debut, true
    );
});

test('Single previous play qualifies for bustout', () => {
    const result = fixture(52, [0, 51]);

    assert.strictEqual(result.bustouts.length, 1);
    assert.strictEqual(result.bustouts[0].previousPlays, 1);
});

test('Monster gap also included in total bustouts', () => {
    const result = fixture(102, [0, 101]);

    assert.strictEqual(result.summary.totalBustouts, 1);
    assert.strictEqual(result.summary.monsterGaps, 1);
    assert.strictEqual(result.summary.standardBustouts, 0);
});

test('History sorted chronologically', () => {
    const result = fixture(20, [15, 0, 5]);

    assert.strictEqual(result.songs[0].previousGap, 9);
    assert.strictEqual(result.songs[0].firstShowId, 'show-0');
});

test('Unknown performance show rejected', () => {
    assert.throws(() => buildGapStatistics([], {
        performances: [{
            showId: 'unknown',
            identityKey: 'a'
        }]
    }));
});

console.log('\n=== ARCHIVE INTEGRITY ===');

const { shows } =
    require('./database/musical-events.json');

const performances = buildPerformanceStatistics(shows);
const result = buildGapStatistics(shows, performances);

test('All performance histories accounted for', () => {
    assert.strictEqual(
        result.performanceGaps.length,
        performances.performances.length
    );
});

test('Completed gap count reconciles', () => {
    assert.strictEqual(
        result.completedGaps.length,
        performances.performances.length -
            performances.songs.length
    );
});

test('Exactly one debut per full song identity', () => {
    assert.strictEqual(
        result.performanceGaps.filter(p => p.debut).length,
        performances.songs.length
    );
});

test('Play counts agree with performance engine', () => {
    const counts = new Map(
        performances.songs.map(s => [
            s.identityKey, s.playCount
        ])
    );

    for (const song of result.songs) {
        assert.strictEqual(
            song.playCount, counts.get(song.identityKey)
        );
    }
});

test('Every historical gap independently verified', () => {
    const positions = new Map(
        shows.map((s, i) => [s.showId, i])
    );

    for (const gap of result.completedGaps) {
        assert.strictEqual(
            gap.gap,
            positions.get(gap.showId) -
            positions.get(gap.previousShowId) - 1
        );
    }
});

test('Every current gap independently verified', () => {
    const positions = new Map(
        shows.map((s, i) => [s.showId, i])
    );

    for (const song of result.songs) {
        assert.strictEqual(
            song.currentGap,
            shows.length - 1 -
                positions.get(song.lastShowId)
        );
    }
});

test('All qualifying bustouts included', () => {
    assert.strictEqual(
        result.bustouts.length,
        result.completedGaps.filter(g => g.gap >= 50).length
    );
});

test('All qualifying monster gaps included', () => {
    assert.strictEqual(
        result.summary.monsterGaps,
        result.completedGaps.filter(g => g.gap >= 100).length
    );
});

test('Bustout categories reconcile', () => {
    assert.strictEqual(
        result.summary.totalBustouts,
        result.summary.standardBustouts +
            result.summary.monsterGaps
    );
});

console.log(`\nPassed: ${passed}/${passed + failed}`);

if (failed) process.exitCode = 1;
