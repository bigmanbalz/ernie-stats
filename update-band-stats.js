const fs = require("fs");
const fetch = require("node-fetch");
const config = require("./config");

const DATABASE = "./database/ernie-data.json";
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT = 30000;
const REQUEST_DELAY = 3000;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function fetchPage(page) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(
        `https://api.setlist.fm/rest/1.0/artist/${config.ARTIST_ID}/setlists?p=${page}`,
        {
          headers: {
            "Accept": "application/json",
            "x-api-key": config.API_KEY
          },
          timeout: REQUEST_TIMEOUT
        }
      );

      if (!response.ok) {
        const error = new Error(`API error ${response.status}`);

        error.permanent =
          response.status < 500 &&
          response.status !== 429 &&
          response.status !== 408;

        throw error;
      }

      return await response.json();

    } catch (error) {
      console.error(
        `Page ${page}, attempt ${attempt}: ${error.message}`
      );

      if (error.permanent || attempt === MAX_ATTEMPTS) {
        throw error;
      }

      await sleep(5000 * attempt);
    }
  }
}

async function fetchSetlists() {
  const allShows = [];
  let page = 1;
  let totalPages = 1;
  let expectedTotal = null;
  let expectedPageSize = null;

  while (page <= totalPages) {
    console.log(`Fetching page ${page}...`);

    const data = await fetchPage(page);

    if (
      !data ||
      !Array.isArray(data.setlist) ||
      !Number.isInteger(data.total) ||
      data.total <= 0 ||
      !Number.isInteger(data.itemsPerPage) ||
      data.itemsPerPage <= 0 ||
      data.page !== page
    ) {
      throw new Error(`Invalid API response on page ${page}`);
    }

    if (expectedTotal === null) {
      expectedTotal = data.total;
      expectedPageSize = data.itemsPerPage;
      totalPages = Math.ceil(expectedTotal / expectedPageSize);
    }

    if (
      data.total !== expectedTotal ||
      data.itemsPerPage !== expectedPageSize
    ) {
      throw new Error("API pagination changed during download.");
    }

    const expectedItems = Math.min(
      expectedPageSize,
      expectedTotal - (page - 1) * expectedPageSize
    );

    if (data.setlist.length !== expectedItems) {
      throw new Error(`Incomplete results on page ${page}`);
    }

    allShows.push(...data.setlist);

    console.log(
      `Fetched page ${page}/${totalPages} ` +
      `(${allShows.length}/${expectedTotal} shows)`
    );

    page++;

    if (page <= totalPages) {
      await sleep(REQUEST_DELAY);
    }
  }

  return { shows: allShows, expectedTotal };
}

function validDate(value) {
  if (typeof value !== "string") return false;

  const match = value.match(/^(\d{2})-(\d{2})-(\d{4})$/);

  if (!match) return false;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

function validateShows(
  shows,
  expectedTotal,
  previousShows = [],
  allowReduction = false
) {
  if (!Array.isArray(shows) || shows.length === 0) {
    throw new Error("Downloaded database is empty or invalid.");
  }

  if (shows.length !== expectedTotal) {
    throw new Error(
      `Expected ${expectedTotal} shows, received ${shows.length}.`
    );
  }

  const ids = new Set();

  for (const show of shows) {
    if (
      !show ||
      typeof show.id !== "string" ||
      !show.id.trim()
    ) {
      throw new Error("Show is missing a valid ID.");
    }

    if (ids.has(show.id)) {
      throw new Error(`Duplicate show ID: ${show.id}`);
    }

    ids.add(show.id);

    if (!validDate(show.eventDate)) {
      throw new Error(`Invalid date for show ${show.id}`);
    }

    if (
      !show.venue?.name?.trim() ||
      !show.venue?.city?.name?.trim()
    ) {
      throw new Error(`Missing location for show ${show.id}`);
    }

    if (!Array.isArray(show.sets?.set)) {
      throw new Error(`Invalid setlist structure for ${show.id}`);
    }

    for (const set of show.sets.set) {
      if (!Array.isArray(set.song)) {
        throw new Error(`Invalid song list for ${show.id}`);
      }

      for (const song of set.song) {
        if (!song || typeof song.name !== "string" ||
            !song.name.trim()) {
          throw new Error(`Invalid song entry for ${show.id}`);
        }
      }
    }
  }

  if (!Array.isArray(previousShows)) {
    throw new Error("Existing database is invalid.");
  }

  const missingShows = previousShows.filter(
    show => !ids.has(show.id)
  );

  if (
    shows.length < previousShows.length ||
    missingShows.length > 0
  ) {
    console.warn(
      `Previous database: ${previousShows.length} shows`
    );

    console.warn(
      `Downloaded database: ${shows.length} shows`
    );

    console.warn(
      `Previously documented IDs missing: ${missingShows.length}`
    );

    for (const show of missingShows) {
      console.warn(
        `${show.id} | ${show.eventDate} | ${show.venue?.name}`
      );
    }

    if (!allowReduction) {
      throw new Error(
        "Previously documented shows are missing. Review required."
      );
    }

    console.warn("Manual removal override enabled.");
  }

  return true;
}

function saveDatabase(shows, path = DATABASE) {
  const temporaryPath = path + ".tmp-" + process.pid;

  try {
    fs.writeFileSync(
      temporaryPath,
      JSON.stringify(shows, null, 2)
    );

    fs.renameSync(temporaryPath, path);

  } finally {
    if (fs.existsSync(temporaryPath)) {
      fs.unlinkSync(temporaryPath);
    }
  }
}

async function main() {
  try {
    const previousShows = fs.existsSync(DATABASE)
      ? JSON.parse(fs.readFileSync(DATABASE, "utf8"))
      : [];

    const { shows, expectedTotal } = await fetchSetlists();

    validateShows(
      shows,
      expectedTotal,
      previousShows,
      process.argv.includes("--allow-reduction")
    );

    console.log("Database validation passed.");

    saveDatabase(shows);

    console.log("\nComplete!");
    console.log(`Saved ${shows.length} shows.`);

  } catch (error) {
    console.error("\nUPDATE FAILED:");
    console.error(error.message);
    console.error("Database replacement was not completed.");

    process.exitCode = 1;
  }
}

module.exports = {
  validDate,
  validateShows,
  saveDatabase
};

if (require.main === module) {
  main();
}
