-- Adds TMDB widescreen backdrop, release date and audience score to movies.
-- Additive and repeatable: safe to run more than once, existing rows keep NULL until re-imported.
ALTER TABLE movies
    ADD COLUMN IF NOT EXISTS backdrop_url varchar(2048),
    ADD COLUMN IF NOT EXISTS release_date date,
    ADD COLUMN IF NOT EXISTS vote_average double precision
        CHECK (vote_average IS NULL OR (vote_average >= 0 AND vote_average <= 10));
