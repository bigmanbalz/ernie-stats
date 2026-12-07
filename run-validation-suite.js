/**
 * Ernie Archive — Backend Validation Runner
 *
 * Runs explicitly registered validation suites
 * in isolated Node.js processes.
 *
 * Usage:
 *   node run-validation-suite.js
 *   node run-validation-suite.js core
 *   node run-validation-suite.js integration
 *
 * Returns a nonzero exit status if any suite fails.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const suites = [
    {
        name: 'Musical Database',
        file: 'validate-musical-database.js',
        group: 'core'
    },
    {
        name: 'Performance Statistics',
        file: 'validate-performance-statistics.js',
        group: 'core'
    },
    {
        name: 'Gaps & Bustouts',
        file: 'validate-gap-statistics.js',
        group: 'core'
    },
    {
        name: 'Positions & Debuts',
        file: 'validate-position-statistics.js',
        group: 'core'
    },
    {
        name: 'Jams & Teases',
        file: 'validate-reference-statistics.js',
        group: 'core'
    },
    {
        name: 'Pairings & Sequences',
        file: 'validate-sequence-statistics.js',
        group: 'core'
    },
    {
        name: 'Locations & Regions',
        file: 'validate-location-statistics.js',
        group: 'core'
    },
    {
        name: 'Annual Statistics',
        file: 'validate-annual-statistics.js',
        group: 'core'
    },
    {
        name: 'Records & Just for Fun',
        file: 'validate-record-fun-statistics.js',
        group: 'core'
    },
    {
        name: 'Band Tools',
        file: 'validate-band-tools.js',
        group: 'core'
    },
    {
        name: 'Integrated Statistical Engine',
        file: 'validate-integrated-engine.js',
        group: 'integration'
    },
    {
        name: 'Archive Changes',
        file: 'validate-archive-changes.js',
        group: 'integration'
    },
    {
        name: 'Database Publication',
        file: 'validate-database-publication.js',
        group: 'integration'
    },
    {
        name: 'Publication Safeguards',
        file: 'validate-publication-safeguards.js',
        group: 'integration'
    }
];

/**
 * Support existing validator reporting formats.
 * Never infer a successful result from output alone.
 * Process exit status remains authoritative.
 */

function readCheckCounts(output) {
    const fraction = [
        ...output.matchAll(
            /Passed:\s*(\d+)\s*\/\s*(\d+)/gi
        )
    ].pop();

    if (fraction) {
        return {
            passed: Number(fraction[1]),
            total: Number(fraction[2])
        };
    }

    const passed = output.match(
        /^Passed:\s*(\d+)\s*$/m
    );

    const total = output.match(
        /^Total:\s*(\d+)\s*$/m
    );

    if (passed && total) {
        return {
            passed: Number(passed[1]),
            total: Number(total[1])
        };
    }

    const musical = output.match(
        /(?:Validation results|Validation checks|Checks passed|Tests passed|Validation passed|Validation):\s*(\d+)\s*\/\s*(\d+)/i
    );

    if (musical) {
        return {
            passed: Number(musical[1]),
            total: Number(musical[2])
        };
    }

    return null;
}

function runSuite(suite) {
    const start = Date.now();

    const filename = path.join(
        __dirname, suite.file
    );

    if (!fs.existsSync(filename)) {
        return {
            ...suite,
            success: false,
            checks: null,
            seconds: 0,
            output: 'Missing validator: ' +
                suite.file
        };
    }

    const result = spawnSync(
        process.execPath,
        [filename],
        {
            cwd: __dirname,
            encoding: 'utf8',
            maxBuffer: 32 * 1024 * 1024,
            timeout: 300000
        }
    );

    const output = [
        result.stdout || '',
        result.stderr || '',
        result.error?.message || ''
    ].filter(Boolean).join('\n');

    const checks = readCheckCounts(output);

    const success =
        result.status === 0 &&
        !result.error &&
        !result.signal &&
        (
            !checks ||
            checks.passed === checks.total
        );

    return {
        ...suite,
        success,
        checks,
        seconds:
            (Date.now() - start) / 1000,
        output
    };
}

function main() {
    const group = process.argv[2] || 'all';

    if (
        !['all', 'core', 'integration']
            .includes(group)
    ) {
        console.error(
            'Unknown validation group: ' + group
        );

        process.exitCode = 1;
        return;
    }

    const selected = suites.filter(
        suite =>
            group === 'all' ||
            suite.group === group
    );

    const started = Date.now();
    const results = [];

    console.log(
        '\n========================================'
    );

    console.log('THE ERNIE ARCHIVE');
    console.log('Backend Validation');
    console.log('Group: ' + group);
    console.log('Node: ' + process.version);

    console.log(
        '========================================\n'
    );

    for (const suite of selected) {
        console.log('Running: ' + suite.name);

        const result = runSuite(suite);

        results.push(result);

        const counts = result.checks
            ? ' | ' +
                result.checks.passed +
                '/' +
                result.checks.total
            : '';

        console.log(
            (result.success ? 'PASS' : 'FAIL') +
            counts +
            ' | ' +
            result.seconds.toFixed(2) +
            's\n'
        );

        if (
            !result.success ||
            process.env.VERBOSE === '1'
        ) {
            console.log(result.output);
        }
    }

    const successful = results.filter(
        result => result.success
    );

    const failed = results.filter(
        result => !result.success
    );

    const counted = results.filter(
        result => result.checks
    );

    const passedChecks = counted.reduce(
        (sum, result) =>
            sum + result.checks.passed,
        0
    );

    const totalChecks = counted.reduce(
        (sum, result) =>
            sum + result.checks.total,
        0
    );

    console.log('=== VALIDATION SUMMARY ===');

    console.table(
        results.map(result => ({
            Suite: result.name,
            Group: result.group,
            Status:
                result.success ? 'PASS' : 'FAIL',
            Checks: result.checks
                ? result.checks.passed +
                    '/' + result.checks.total
                : 'Not reported',
            Seconds:
                result.seconds.toFixed(2)
        }))
    );

    console.log(
        'Suites passed: ' +
        successful.length +
        '/' + results.length
    );

    console.log(
        'Reported checks passed: ' +
        passedChecks + '/' + totalChecks
    );

    console.log(
        'Suites without parsed counts: ' +
        (results.length - counted.length)
    );

    console.log(
        'Execution time: ' +
        (
            (Date.now() - started) / 1000
        ).toFixed(2) + 's'
    );

    if (failed.length) {
        console.error(
            '\nVALIDATION FAILED'
        );

        process.exitCode = 1;
    } else {
        console.log(
            '\nALL REGISTERED SUITES PASSED'
        );
    }
}

if (require.main === module) {
    main();
}
